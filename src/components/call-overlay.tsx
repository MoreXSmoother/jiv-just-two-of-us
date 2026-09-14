import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Mic, MicOff, Phone, PhoneOff, Volume2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json, TablesUpdate } from "@/integrations/supabase/types";

export type CallKind = "voice" | "video";
type CallState = "idle" | "calling" | "incoming" | "connected";
type CallSession = {
  id: string; pair_id: string; caller_id: string; callee_id: string;
  kind: CallKind; status: string; offer: RTCSessionDescriptionInit | null;
  answer: RTCSessionDescriptionInit | null; expires_at: string; ended_at: string | null;
};
type IceRow = { id: string; call_id: string; sender_id: string; candidate: RTCIceCandidateInit };

const rtcConfig: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    ...(import.meta.env["VITE_TURN_URL"] ? [{
      urls: import.meta.env["VITE_TURN_URL"],
      username: import.meta.env["VITE_TURN_USERNAME"],
      credential: import.meta.env["VITE_TURN_CREDENTIAL"],
    }] : []),
  ],
};

export function CallOverlay({ pairId, userId, partnerId, partnerName, externalStart, onExternalStartConsumed }: {
  pairId: string; userId: string; partnerId: string; partnerName: string;
  externalStart?: { kind: CallKind; nonce: number } | null;
  onExternalStartConsumed?: () => void;
}) {
  const pc = useRef<RTCPeerConnection | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const callId = useRef<string | null>(null);
  const stateRef = useRef<CallState>("idle");
  const kindRef = useRef<CallKind>("voice");
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const seenIce = useRef(new Set<string>());
  const mounted = useRef(true);
  const [state, setState] = useState<CallState>("idle");
  const [kind, setKind] = useState<CallKind>("voice");
  const [incomingKind, setIncomingKind] = useState<CallKind>("voice");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setCallState = (next: CallState) => { stateRef.current = next; if (mounted.current) setState(next); };
  const setCallKind = (next: CallKind) => { kindRef.current = next; if (mounted.current) setKind(next); };

  const cleanup = () => {
    pc.current?.close(); pc.current = null;
    stream.current?.getTracks().forEach((track) => track.stop()); stream.current = null;
    pendingIce.current = []; seenIce.current.clear(); callId.current = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    setCallState("idle"); setMuted(false); setCameraOff(false);
  };

  const updateSession = async (id: string, patch: TablesUpdate<"call_sessions">) => {
    const { error: updateError } = await supabase.from("call_sessions").update(patch).eq("id", id);
    if (updateError) throw updateError;
  };

  const addCandidate = async (id: string, candidate: RTCIceCandidate) => {
    await supabase.from("call_ice_candidates").insert({
      call_id: id, sender_id: userId, candidate: candidate.toJSON() as unknown as Json,
    });
  };

  const flushIce = async () => {
    if (!pc.current?.remoteDescription) return;
    const pending = pendingIce.current.splice(0);
    for (const candidate of pending) {
      try { await pc.current.addIceCandidate(candidate); } catch { /* stale candidate */ }
    }
  };

  const loadCandidates = async (id: string) => {
    const { data } = await supabase.from("call_ice_candidates")
      .select("id,call_id,sender_id,candidate").eq("call_id", id).neq("sender_id", userId).order("created_at");
    for (const row of (data ?? []) as IceRow[]) {
      if (seenIce.current.has(row.id)) continue;
      seenIce.current.add(row.id);
      if (pc.current?.remoteDescription) {
        try { await pc.current.addIceCandidate(row.candidate); } catch { /* stale */ }
      } else pendingIce.current.push(row.candidate);
    }
    await flushIce();
  };

  const createPeer = async (callKind: CallKind, getMedia: boolean) => {
    const peer = new RTCPeerConnection(rtcConfig);
    pc.current = peer;
    if (getMedia) {
      const local = await navigator.mediaDevices.getUserMedia({ audio: true, video: callKind === "video" });
      stream.current = local;
      local.getTracks().forEach((track) => peer.addTrack(track, local));
      setCameraOff(callKind !== "video");
    }
    peer.ontrack = (event) => { if (remoteVideo.current) remoteVideo.current.srcObject = event.streams[0] ?? null; };
    peer.onicecandidate = (event) => { if (event.candidate && callId.current) void addCandidate(callId.current, event.candidate); };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") setCallState("connected");
      if (["failed", "closed"].includes(peer.connectionState) && stateRef.current !== "idle") {
        setError("Call connection was lost.");
        void endCall(false);
      }
    };
    return peer;
  };

  const endCall = async (notify = true) => {
    const id = callId.current;
    if (notify && id) { try { await updateSession(id, { status: "ended", ended_at: new Date().toISOString() }); } catch {} }
    cleanup();
  };

  const start = async (callKind: CallKind) => {
    if (stateRef.current !== "idle") return;
    try {
      setError(null); setCallKind(callKind); setCallState("calling");
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error("Calls aren't supported in this browser.");
      const peer = await createPeer(callKind, true);
      const offer = await peer.createOffer();
      const sessionId = crypto.randomUUID();
      const { data: sessionRow, error: insertError } = await supabase.from("call_sessions").insert({
        id: sessionId, pair_id: pairId, caller_id: userId, callee_id: partnerId,
        kind: callKind, status: "ringing", offer: offer as unknown as Json,
      }).select("*").single();
      if (insertError || !sessionRow) throw insertError ?? new Error("Couldn’t start the call.");
      callId.current = sessionRow.id;
      await peer.setLocalDescription(offer);
      await loadCandidates(sessionRow.id);
    } catch (e) {
      cleanup(); setError(e instanceof Error ? e.message : "Couldn’t start the call.");
    }
  };

  const accept = async () => {
    const id = callId.current;
    if (!id || !pc.current) return;
    try {
      setError(null);
      const local = await navigator.mediaDevices.getUserMedia({ audio: true, video: incomingKind === "video" });
      stream.current = local; local.getTracks().forEach((track) => pc.current?.addTrack(track, local));
      setCameraOff(incomingKind !== "video");
      const answer = await pc.current.createAnswer(); await pc.current.setLocalDescription(answer);
      await updateSession(id, { answer: answer as unknown as Json, status: "accepted" });
      await loadCandidates(id); setCallState("connected");
    } catch (e) {
      try { await updateSession(id, { status: "rejected", ended_at: new Date().toISOString() }); } catch {}
      cleanup(); setError(e instanceof Error ? e.message : "Couldn’t access your microphone/camera.");
    }
  };

  const reject = async () => { const id = callId.current; if (id) await updateSession(id, { status: "rejected", ended_at: new Date().toISOString() }).catch(() => {}); cleanup(); };

  useEffect(() => {
    mounted.current = true;
    const poll = window.setInterval(async () => {
      try {
        if (stateRef.current === "calling" && callId.current) {
          const { data: row } = await supabase.from("call_sessions").select("*").eq("id", callId.current).maybeSingle();
          if (!row) return;
          const sessionRow = row as CallSession;
          if (sessionRow.status === "rejected" || sessionRow.status === "ended" || new Date(sessionRow.expires_at) <= new Date()) {
            setError("No answer."); await endCall(false); return;
          }
          if (sessionRow.answer && pc.current?.remoteDescription === null) {
            await pc.current.setRemoteDescription(sessionRow.answer); await flushIce(); setCallState("connected");
          }
          await loadCandidates(sessionRow.id);
        } else if (stateRef.current === "incoming" && callId.current) {
          await loadCandidates(callId.current);
        } else if (stateRef.current === "idle") {
          const { data: rows } = await supabase.from("call_sessions").select("*")
            .eq("pair_id", pairId).eq("callee_id", userId).eq("status", "ringing")
            .gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1);
          const sessionRow = (rows?.[0] as CallSession | undefined);
          if (!sessionRow?.offer) return;
          callId.current = sessionRow.id; setCallKind(sessionRow.kind); setIncomingKind(sessionRow.kind);
          setCallState("incoming");
          const peer = await createPeer(sessionRow.kind, false);
          await peer.setRemoteDescription(sessionRow.offer); await loadCandidates(sessionRow.id);
        }
      } catch (e) {
        if (stateRef.current !== "idle" && mounted.current) setError(e instanceof Error ? e.message : "Call signaling failed.");
      }
    }, 700);
    return () => { mounted.current = false; window.clearInterval(poll); void endCall(false); };
  }, [pairId, userId, partnerId]);

  useEffect(() => { if (externalStart) void start(externalStart.kind).finally(() => onExternalStartConsumed?.()); }, [externalStart?.nonce]);

  if (state === "idle" && !error) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/25 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md overflow-hidden rounded-[32px] bg-paper shadow-2xl ring-1 ring-line">
        <div className="relative aspect-[4/5] bg-cream">
          <video ref={remoteVideo} autoPlay playsInline className={`absolute inset-0 h-full w-full object-cover ${kind === "video" ? "" : "opacity-0"}`} />
          {kind === "video" && stream.current && <LocalVideo stream={stream.current} />}
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
            <div className="rounded-full bg-paper/75 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.18em] backdrop-blur">{kind} call</div>
            <button type="button" onClick={() => void endCall()} className="rounded-full bg-paper/75 p-2 backdrop-blur" aria-label="Close call"><X className="size-4" /></button>
          </div>
          {state !== "connected" && <div className="absolute inset-0 grid place-items-center p-8 text-center"><div>
            <div className="mx-auto grid size-20 place-items-center rounded-full bg-rose/45 ring-1 ring-line"><Phone className="size-7 text-terra" /></div>
            <p className="mt-4 font-display text-2xl italic">{state === "incoming" ? `${partnerName} is calling` : `Calling ${partnerName}…`}</p>
            {error && <p className="mt-2 text-xs text-terra">{error}</p>}
            {state === "incoming" && <p className="mt-1 text-xs text-ink-soft">{incomingKind === "video" ? "Video call" : "Voice call"}</p>}
          </div></div>}
        </div>
        <div className="flex items-center justify-center gap-3 bg-paper px-5 py-5">
          {state === "incoming" ? <>
            <button type="button" onClick={() => void reject()} className="grid size-12 place-items-center rounded-full bg-cream ring-1 ring-line"><PhoneOff className="size-5 text-terra" /></button>
            <button type="button" onClick={() => void accept()} className="grid size-12 place-items-center rounded-full bg-terra text-paper"><Phone className="size-5" /></button>
          </> : <>
            <button type="button" onClick={() => { stream.current?.getAudioTracks().forEach((t) => { t.enabled = muted; }); setMuted((v) => !v); }} className={`grid size-11 place-items-center rounded-full ring-1 ring-line ${muted ? "bg-terra text-paper" : "bg-cream"}`} aria-label="Toggle microphone">{muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}</button>
            {kind === "video" && <button type="button" onClick={() => { stream.current?.getVideoTracks().forEach((t) => { t.enabled = cameraOff; }); setCameraOff((v) => !v); }} className={`grid size-11 place-items-center rounded-full ring-1 ring-line ${cameraOff ? "bg-terra text-paper" : "bg-cream"}`} aria-label="Toggle camera">{cameraOff ? <CameraOff className="size-4" /> : <Camera className="size-4" />}</button>}
            <button type="button" onClick={() => void endCall()} className="grid size-12 place-items-center rounded-full bg-terra text-paper"><PhoneOff className="size-5" /></button>
            <button type="button" className="grid size-11 place-items-center rounded-full bg-cream ring-1 ring-line" aria-label="Speaker"><Volume2 className="size-4" /></button>
          </>}
        </div>
      </div>
    </div>
  );
}

function LocalVideo({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream; }, [stream]);
  return <video ref={ref} autoPlay muted playsInline className="absolute bottom-4 right-4 z-10 h-28 w-20 rounded-2xl object-cover ring-2 ring-paper shadow-lg" />;
}
