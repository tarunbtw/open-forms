import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useRequest } from "../lib/useWorkspace";
import type { Form } from "../lib/forms";
import { Modal } from "./Modal";

function count(n: number, label: string) {
  return n.toLocaleString() + " " + label + (n === 1 ? "" : "s");
}
function Export({ form }: { form?: Form }) {
  return (
    <a
      className="textlink"
      download
      href={
        form
          ? "/api/forms/" + form.id + "/submissions/export?format=json"
          : "/api/account/export"
      }
    >
      <Download />
      Export {form ? "" : "all "}submissions as JSON
    </a>
  );
}
function Confirmation({
  expected,
  busy,
  cancel,
  remove,
}: {
  expected: string;
  busy: boolean;
  cancel: () => void;
  remove: (value: string) => void;
}) {
  const [value, set] = useState("");
  return (
    <>
      <label>
        Type <strong>{expected}</strong> to confirm
        <input
          autoComplete="off"
          spellCheck={false}
          value={value}
          disabled={busy}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="actions confirm-buttons">
        <button className="btn" disabled={busy} onClick={cancel}>
          Cancel
        </button>
        <button
          className="btn primary"
          disabled={busy || value !== expected}
          onClick={() => remove(value)}
        >
          {busy ? "Deleting…" : "Delete permanently"}
        </button>
      </div>
    </>
  );
}
export function DeleteForm({
  userId,
  form,
  close,
}: {
  userId: string;
  form: Form;
  close: () => void;
}) {
  const request = useRequest(userId);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  async function remove(name: string) {
    wait(true);
    try {
      await request("/forms/" + form.id, "DELETE", {
        name,
        archivedAt: form.archivedAt,
      });
      window.location.replace("/dashboard/archived");
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Modal
      title="Delete this form?"
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="delete-panel">
        <p>
          This permanently removes all schema versions and{" "}
          {count(form.submissionCount, "submission")}. You cannot undo this.
        </p>
        <Export form={form} />
        {error && <p role="alert">{error}</p>}
        <Confirmation
          expected={form.name}
          busy={busy}
          cancel={close}
          remove={remove}
        />
      </div>
    </Modal>
  );
}

type Summary = {
  forms: number;
  submissions: number;
  password: boolean;
  google: boolean;
  verifiedUntil: string | null;
};
export function DeleteAccount({
  userId,
  email,
  close,
}: {
  userId: string;
  email: string;
  close: () => void;
}) {
  const request = useRequest(userId);
  const client = useQueryClient();
  const [busy, wait] = useState(false);
  const [error, fail] = useState(() =>
    new URLSearchParams(location.search).get("deletion") === "failed"
      ? "Google verification failed. Choose the Google account you signed up with."
      : "",
  );
  const { data, isError, refetch } = useQuery({
    queryKey: ["deletion", userId],
    gcTime: 0,
    staleTime: 0,
    retry: false,
    queryFn: () => request<Summary>("/account/deletion-summary"),
  });
  const until = data?.verifiedUntil;
  useEffect(() => {
    if (!until) return;
    const timer = setTimeout(
      () => {
        fail("Verification expired. Verify again.");
        void refetch();
      },
      Math.max(1000, Date.parse(until) - Date.now() + 500),
    );
    return () => clearTimeout(timer);
  }, [until, refetch]);
  async function run(action: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await action();
    } catch (e) {
      fail((e as Error).message);
      await refetch();
    } finally {
      wait(false);
    }
  }
  function cancel() {
    if (busy) return;
    if (!until) {
      close();
      return;
    }
    void run(async () => {
      await request("/account/reauthenticate", "DELETE");
      close();
    });
  }
  return (
    <Modal title="Delete account?" close={cancel}>
      <div className="delete-panel">
        {isError ? (
          <button className="btn" onClick={() => void refetch()}>
            Retry loading account
          </button>
        ) : !data ? (
          <p>Checking your account…</p>
        ) : (
          <>
            <p>
              Deleting <strong>{email}</strong> permanently removes{" "}
              {count(data.forms, "form")} and{" "}
              {count(data.submissions, "submission")}, including archived forms.
              All endpoints stop working and every session ends.
            </p>
            <Export />
            {error && <p role="alert">{error}</p>}
            {until ? (
              <>
                <p>
                  Verification expires at {new Date(until).toLocaleTimeString()}
                  . Deletion cannot be undone.
                </p>
                <Confirmation
                  expected="DELETE"
                  busy={busy}
                  cancel={cancel}
                  remove={(confirmation) =>
                    void run(async () => {
                      await request("/account", "DELETE", { confirmation });
                      client.clear();
                      window.location.replace("/");
                    })
                  }
                />
              </>
            ) : (
              <>
                {data.password && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const password = new FormData(e.currentTarget).get(
                        "password",
                      );
                      void run(async () => {
                        await request("/account/reauthenticate", "POST", {
                          password,
                        });
                        await refetch();
                      });
                    }}
                  >
                    <label>
                      Current password
                      <input
                        required
                        type="password"
                        name="password"
                        autoComplete="current-password"
                        maxLength={128}
                      />
                    </label>
                    <button disabled={busy} className="btn">
                      Verify password
                    </button>
                  </form>
                )}
                {data.google && (
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const { url } = await request<{ url: string }>(
                          "/account/reauthenticate/google",
                          "POST",
                          {},
                        );
                        window.location.assign(url);
                      })
                    }
                  >
                    Verify with Google
                  </button>
                )}
                {!data.password && !data.google && (
                  <p>
                    Google sign-in is disabled. Ask the administrator to enable
                    it to verify your identity.
                  </p>
                )}
                <button className="textlink" disabled={busy} onClick={cancel}>
                  Cancel
                </button>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
