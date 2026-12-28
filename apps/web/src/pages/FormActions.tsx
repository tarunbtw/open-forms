import { DeleteForm } from "./Deletion";
import { useRef, useState, useEffect } from "react";
import {
  Archive,
  ArchiveRestore,
  Ellipsis,
  Pause,
  Play,
  RefreshCw,
} from "lucide-react";
import type { Form, LifecycleAction } from "../lib/forms";
import { Modal } from "./Modal";

export function Status({ form }: { form: Pick<Form, "status"> }) {
  return <span className={"form-status " + form.status}>{form.status}</span>;
}

export function FormActions({
  userId,
  form,
  busy,
  run,
}: {
  userId: string;
  form: Form;
  busy: boolean;
  run: (form: Form, action: LifecycleAction) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [open, show] = useState(false);
  const [confirmation, confirm] = useState<{
    form: Form;
    action: "archive" | "regenerate";
  }>();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) show(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  if (form.status === "archived")
    return (
      <>
        <button
          className="btn small delete-entry"
          disabled={busy}
          onClick={() => setDeleting(true)}
        >
          Delete form
        </button>
        {deleting && (
          <DeleteForm
            form={form}
            userId={userId}
            close={() => setDeleting(false)}
          />
        )}
        <button
          className="btn small"
          disabled={busy}
          onClick={() => run(form, "restore")}
        >
          <ArchiveRestore />
          Restore
        </button>
      </>
    );
  const active = form.status === "active";
  const rotating = confirmation?.action === "regenerate";
  function choose(action: LifecycleAction) {
    show(false);
    trigger.current?.focus();
    if (action === "archive" || action === "regenerate")
      confirm({ form, action });
    else run(form, action);
  }
  return (
    <>
      <div
        className="form-actions"
        ref={root}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) show(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            show(false);
            trigger.current?.focus();
          }
        }}
      >
        <button
          className="btn small"
          ref={trigger}
          aria-label="Form actions"
          aria-expanded={open}
          disabled={busy}
          onClick={() => show(!open)}
        >
          <Ellipsis />
        </button>
        {open && (
          <div className="action-list">
            <button onClick={() => choose(active ? "pause" : "resume")}>
              {active ? <Pause /> : <Play />}
              {active ? "Pause collection" : "Resume collection"}
            </button>
            <button onClick={() => choose("regenerate")}>
              <RefreshCw />
              Regenerate endpoint
            </button>
            <button onClick={() => choose("archive")}>
              <Archive />
              Archive form
            </button>
          </div>
        )}
      </div>
      {confirmation && (
        <Modal
          title={rotating ? "Regenerate endpoint?" : "Archive form?"}
          close={() => confirm(undefined)}
        >
          <p className="confirm-message">
            {rotating
              ? "The current URL will stop working immediately. Update every integration with the new URL. Existing submissions will stay in your inbox."
              : "This will stop collection and move the form to Archived. You can still view and export submissions. Restoring the form leaves collection paused."}
          </p>
          <div className="actions confirm-buttons">
            <button className="btn small" onClick={() => confirm(undefined)}>
              Cancel
            </button>
            <button
              className="btn primary small"
              disabled={busy}
              onClick={() => {
                run(confirmation.form, confirmation.action);
                confirm(undefined);
              }}
            >
              {rotating ? "Regenerate endpoint" : "Archive form"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
