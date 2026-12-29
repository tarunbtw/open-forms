"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";

export type Receipt = { id: string; received: true; version: number };
export type SubmissionError = {
  status: number;
  message: string;
  fields: Record<string, string[]>;
  retryAfter: number | null;
};
export type FormState =
  | { status: "idle" | "pending"; error: null; receipt: null }
  | { status: "success"; error: null; receipt: Receipt }
  | { status: "error"; error: SubmissionError; receipt: null };

export type OpenFormProps = Omit<
  ComponentPropsWithoutRef<"form">,
  "action" | "method" | "encType" | "onSubmit" | "children"
> & {
  endpoint: string;
  children: ReactNode | ((state: FormState) => ReactNode);
};

const idle: FormState = { status: "idle", error: null, receipt: null };

export function OpenForm(props: OpenFormProps) {
  return <SubmissionForm key={props.endpoint} {...props} />;
}

function SubmissionForm({
  endpoint,
  children,
  onReset,
  ...props
}: OpenFormProps) {
  const [state, setState] = useState<FormState>(idle);
  const active = useRef<AbortController | null>(null);
  const attempt = useRef<{ payload: string; key: string } | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  async function submit(form: HTMLFormElement, submitter: HTMLElement | null) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const timer = setTimeout(() => controller.abort(), 60000);
    setState({ status: "pending", error: null, receipt: null });
    function fail(
      message: string,
      status = 0,
      fields = {},
      retryAfter: number | null = null,
    ) {
      setState({
        status: "error",
        receipt: null,
        error: { message, status, fields, retryAfter },
      });
    }
    try {
      const data = new FormData(form, submitter);
      for (const value of data.values()) {
        if (typeof value !== "string" && (value.name || value.size))
          return fail("File uploads are not supported.");
      }
      const payload = JSON.stringify([...data]);
      if (!crypto.randomUUID)
        return fail("Use HTTPS or localhost to submit this form.");
      if (attempt.current?.payload !== payload)
        attempt.current = { payload, key: crypto.randomUUID() };
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        headers: { "Idempotency-Key": attempt.current.key },
        body: data,
        signal: controller.signal,
      });
      const body = await response.json().catch(() => null);
      if (
        response.status === 201 &&
        body?.received === true &&
        typeof body.id === "string" &&
        Number.isInteger(body.version)
      ) {
        attempt.current = null;
        setState({ status: "success", error: null, receipt: body });
        return;
      }
      const fields = body?.errors ?? {};
      const retry = response.headers.get("Retry-After");
      fail(
        typeof body?.error === "string"
          ? body.error
          : response.status === 422
            ? "Check the submitted fields."
            : "Could not confirm submission.",
        response.status,
        fields,
        retry && /^\d+$/.test(retry) ? Number(retry) : null,
      );
    } catch {
      fail("Could not confirm submission. Retry with the same values.");
    } finally {
      clearTimeout(timer);
      active.current = null;
    }
  }

  return (
    <form
      {...props}
      action={endpoint}
      method="post"
      aria-busy={state.status === "pending"}
      onReset={(event) => {
        onReset?.(event);
        if (!event.defaultPrevented && !active.current) {
          attempt.current = null;
          setState(idle);
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void submit(
          event.currentTarget,
          (event.nativeEvent as SubmitEvent).submitter,
        );
      }}
    >
      {typeof children === "function" ? children(state) : children}
    </form>
  );
}
