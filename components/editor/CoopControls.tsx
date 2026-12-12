"use client";
import { useI18n } from "@/hooks/useI18n";

/* eslint-disable react-hooks/set-state-in-effect -- Hydrate room entry from this tab's session storage. */
import { newId } from "@/lib/id";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Users, Radio, LogOut, Share2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useEditor } from "@/stores/editor";
import { usePlay } from "@/stores/play";
import { saveProject } from "@/lib/storage";
import { invitationPath } from "@/lib/invitations";
import { CallPanel } from "./CallPanel";
function remember(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch {}
}
function recall(key: string) {
  try {
    return sessionStorage.getItem(key) || "";
  } catch {
    return "";
  }
}
export function CoopControls({ roomId }: { roomId?: string }) {
  const { tr } = useI18n();
  const router = useRouter();
  const linkField = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<
    "create" | "invite" | "join" | "enter" | null
  >(null);
  const [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    [invite, setInvite] = useState(""),
    [copied, setCopied] = useState(false),
    [error, setError] = useState(""),
    [roomName, setRoomName] = useState(""),
    [checking, setChecking] = useState(false);
  const peers = usePlay((s) => s.peers),
    status = usePlay((s) => s.status),
    connected = usePlay((s) => s.connected),
    entryRoom = usePlay((s) => s.entryRoom);
  useEffect(() => {
    setName(recall("pindou.player"));
    setError("");
    if (!roomId) return;
    setInvite(recall(`pindou.invite.${roomId}`) || window.location.href);
    if (
      recall(`pindou.joined.${roomId}`) ||
      usePlay.getState().entryRoom === roomId
    ) {
      usePlay.setState({ entryRoom: roomId });
      if (recall(`pindou.invite-open.${roomId}`)) {
        remember(`pindou.invite-open.${roomId}`, "");
        setDialog("invite");
      }
      return;
    }
    setDialog("enter");
    setRoomName("");
    setChecking(true);
    const controller = new AbortController();
    fetch(`/api/rooms/${roomId}`, { signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        setRoomName(data.name);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          usePlay.setState({ status: e.message });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, [roomId]);
  function enter(id: string) {
    const player = name.trim() || "Little maker";
    remember("pindou.player", player);
    remember(`pindou.joined.${id}`, "yes");
    usePlay.setState({ entryRoom: id, playerName: player });
    setDialog(null);
  }
  function show(kind: typeof dialog) {
    setError("");
    setCopied(false);
    if (kind === "join") setInvite("");
    setDialog(kind);
  }
  async function create() {
    setBusy(true);
    setError("");
    try {
      useEditor.getState().end();
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project: useEditor.getState().project,
          toys: usePlay.getState().toys,
        }),
      });
      if (!response.ok)
        throw new Error("The room couldn’t open. Please try again.");
      const room = await response.json();
      remember(`pindou.invite.${room.id}`, room.invite);
      remember(`pindou.invite-open.${room.id}`, "yes");
      enter(room.id);
      router.push(`/room/${room.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    setError("");
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
    } catch {
      // The async clipboard is unavailable on ordinary HTTP LAN invitations.
      linkField.current?.focus();
      linkField.current?.select();
      if (document.execCommand("copy")) setCopied(true);
      else setError("Select the invitation link and copy it.");
    }
  }
  async function share() {
    setError("");
    try {
      await navigator.share({ title: "PinDou", url: invite });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) await copy();
    }
  }
  function leave() {
    const project = {
      ...useEditor.getState().project,
      id: newId(),
      name: `${useEditor.getState().project.name.slice(0, 65)} (my copy)`,
    };
    try {
      saveProject(project);
    } catch {}
    useEditor.getState().load(project);
    router.push(`/create/${project.id}`);
  }
  const joined = roomId && entryRoom === roomId;
  return (
    <>
      {!roomId ? (
        <button
          className="secondary coop-entry"
          onClick={() => show("create")}
          aria-haspopup="dialog"
        >
          <Users size={17} />
          <span>{tr("Create together")}</span>
        </button>
      ) : (
        <div className="coop-bar">
          <div className="coop-description">
            <Users size={19} />
            <div>
              <strong>{tr("Our little table")}</strong>
              <span>
                {joined ? tr(status) : tr("Choose your name to join")}
              </span>
            </div>
          </div>
          {joined && (
            <div
              className="room-presence"
              aria-label={tr("People at the table")}
            >
              <i className={connected ? "online" : ""} />
              <span>
                {peers.length + 1}
                {tr(" at the table")}
              </span>
              {peers.slice(0, 3).map((p) => (
                <span className="peer-avatar" key={p.id} title={p.name}>
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
              ))}
            </div>
          )}
          <button
            className="secondary"
            onClick={() => show(joined ? "invite" : "enter")}
          >
            <Users size={16} />
            {joined ? tr("Invite friend") : tr("Join table")}
          </button>
          {joined && <CallPanel roomId={roomId} connected={connected} />}
          {roomId && (
            <button
              className="icon-button"
              title={tr("Leave with your own copy")}
              aria-label={tr("Leave with your own copy")}
              onClick={leave}
            >
              <LogOut size={17} />
            </button>
          )}
        </div>
      )}
      {dialog && (
        <Modal
          title={
            dialog === "create"
              ? tr("A little table for two. Or more.")
              : dialog === "join"
                ? tr("Join your friend’s table.")
                : dialog === "enter"
                  ? tr("Your chair is waiting.")
                  : tr("Pull up a chair.")
          }
          onClose={() => setDialog(null)}
        >
          <div className="coop-dialog">
            <div className="coop-illustration">
              <span />
              <Users size={36} />
              <span />
            </div>
            <p>
              {dialog === "enter"
                ? checking
                  ? tr("Finding your friend’s table…")
                  : roomName
                    ? tr(
                        "You’re joining {0}. Pick a name and start making together.",
                        { 0: roomName },
                      )
                    : tr("This invitation is unavailable.")
                : dialog === "invite"
                  ? tr(
                      "Send this link to a friend. They choose a name and join—no account needed.",
                    )
                  : tr(
                      "Build together in real time. Move each other’s beads, shuffle the boxes, and spill a little color.",
                    )}
            </p>
            {dialog !== "join" && (
              <label>
                {dialog === "invite"
                  ? tr("Your name at the table")
                  : tr("Your name")}
                <input
                  maxLength={24}
                  placeholder={tr("Little maker")}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (dialog === "invite") {
                      const value = e.target.value.trim() || "Little maker";
                      remember("pindou.player", value);
                      usePlay.setState({ playerName: value });
                    }
                  }}
                />
              </label>
            )}
            {dialog === "create" && (
              <button className="primary" disabled={busy} onClick={create}>
                <Radio size={17} />
                {busy ? tr("Setting the table…") : tr("Open shared table")}
              </button>
            )}
            {dialog === "create" && (
              <button className="secondary" onClick={() => show("join")}>
                {tr("Join a friend")}
              </button>
            )}
            {dialog === "enter" && (
              <button
                className="primary"
                disabled={checking || !roomName || !!error}
                onClick={() => enter(roomId!)}
              >
                {tr("Join table")}
              </button>
            )}
            {(dialog === "invite" || dialog === "join") && (
              <label>
                {tr("Invitation link")}
                <input
                  ref={linkField}
                  aria-label={tr("Invitation link")}
                  readOnly={dialog === "invite"}
                  value={invite}
                  placeholder={tr("Paste your friend’s invitation here")}
                  onChange={(e) => setInvite(e.target.value)}
                  onFocus={(e) => {
                    if (dialog === "invite") e.currentTarget.select();
                  }}
                />
              </label>
            )}
            {dialog === "invite" && (
              <div className="invite-actions">
                {typeof navigator.share === "function" && (
                  <button className="secondary" onClick={share}>
                    <Share2 size={17} /> {tr("Share invitation")}
                  </button>
                )}
                <button className="primary" onClick={copy} aria-live="polite">
                  {copied ? <Check size={17} /> : <Copy size={17} />}{" "}
                  {copied ? tr("Link copied") : tr("Copy invitation")}
                </button>
              </div>
            )}
            {dialog === "join" && (
              <button
                className="primary"
                onClick={() => {
                  const path = invitationPath(invite);
                  if (!path) {
                    setError(
                      "Paste a complete PinDou invitation ending in /room/ followed by its room code.",
                    );
                    return;
                  }
                  setDialog(null);
                  router.push(path);
                }}
              >
                {tr("Find table")}
              </button>
            )}
            <small>
              {tr(
                "Anyone with the link can edit. On a local server, friends need the same Wi-Fi and this computer must stay running. Internet play needs a publicly hosted server. Rooms close after a server restart or 12 hours of inactivity; a copy also saves on each device.",
              )}
            </small>
            {error && (
              <p role="alert" className="error-copy">
                {tr(error)}
              </p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
