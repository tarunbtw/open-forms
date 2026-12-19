import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";

const TARGET_ROOTS = ["packages", "apps", "scripts"];
const IGNORED_DIRS = new Set(["node_modules", "dist", ".wrangler", "drizzle"]);
const TS_EXTENSIONS = new Set([".ts", ".tsx"]);
const CSS_EXTENSIONS = new Set([".css"]);

interface CommentViolation {
  file: string;
  line: number;
  column: number;
  kind: string;
}

async function collectFiles(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const results: string[] = [];
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectFiles(fullPath)));
      continue;
    }
    const ext = path.extname(entry.name);
    if (TS_EXTENSIONS.has(ext) || CSS_EXTENSIONS.has(ext)) {
      results.push(fullPath);
    }
  }
  return results;
}

function scanTypeScriptComments(filePath: string, source: string): CommentViolation[] {
  const violations: CommentViolation[] = [];
  const sourceFile = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );

  const recorded = new Set<string>();
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    false,
    filePath.endsWith(".tsx") ? ts.LanguageVariant.JSX : ts.LanguageVariant.Standard,
    source
  );

  let token = scanner.scan();
  while (token !== ts.SyntaxKind.EndOfFileToken) {
    if (
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      const pos = scanner.getTokenPos();
      const text = scanner.getTokenText();
      if (!isInsideStringOrTemplate(sourceFile, pos)) {
        const key = `${pos}:${text.length}`;
        if (!recorded.has(key)) {
          recorded.add(key);
          const { line, character } = sourceFile.getLineAndCharacterOfPosition(pos);
          violations.push({
            file: path.relative(process.cwd(), filePath),
            line: line + 1,
            column: character + 1,
            kind:
              token === ts.SyntaxKind.SingleLineCommentTrivia
                ? "single-line comment"
                : "multi-line comment",
          });
        }
      }
    }
    token = scanner.scan();
  }

  return violations;
}

function isInsideStringOrTemplate(sourceFile: ts.SourceFile, pos: number): boolean {
  let found = false;
  function visit(node: ts.Node): void {
    if (found || pos < node.getFullStart() || pos >= node.getEnd()) {
      return;
    }
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isRegularExpressionLiteral(node)
    ) {
      if (pos >= node.getStart(sourceFile) && pos < node.getEnd()) {
        found = true;
        return;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return found;
}

function scanCssComments(filePath: string, source: string): CommentViolation[] {
  const violations: CommentViolation[] = [];
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    const prev = source[i - 1];
    if (ch === "'" && !inDouble && prev !== "\\") {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle && prev !== "\\") {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === "/" && source[i + 1] === "*") {
      const slice = source.slice(0, i);
      const lines = slice.split("\n");
      violations.push({
        file: path.relative(process.cwd(), filePath),
        line: lines.length,
        column: (lines[lines.length - 1]?.length ?? 0) + 1,
        kind: "css comment",
      });
    }
  }
  return violations;
}

async function main(): Promise<void> {
  const files: string[] = [];
  for (const root of TARGET_ROOTS) {
    files.push(...(await collectFiles(path.resolve(process.cwd(), root))));
  }

  const allViolations: CommentViolation[] = [];
  for (const file of files) {
    const content = await readFile(file, "utf8");
    const ext = path.extname(file);
    if (TS_EXTENSIONS.has(ext)) {
      allViolations.push(...scanTypeScriptComments(file, content));
    } else if (CSS_EXTENSIONS.has(ext)) {
      allViolations.push(...scanCssComments(file, content));
    }
  }

  if (allViolations.length > 0) {
    for (const v of allViolations) {
      console.error(`${v.file}:${v.line}:${v.column} ${v.kind}`);
    }
    console.error(`found ${allViolations.length} comment violations`);
    process.exit(1);
  }

  console.log(`checked ${files.length} files: 0 comments found`);
}

await main();
