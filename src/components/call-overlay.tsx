import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Camera, CameraOff, Mic, MicOff, Phone, PhoneOff, Volume2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export type CallKind = "voice" | "video";
type CallState = "idle" | "calling" | "incoming" | "connected";

type Signal = {
  userId: string;
  callId: string;
  kind: CallKind;
  type: "offer" | "answer" | "ice" | "accept" | "reject" | "end";
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

const rtcConfig: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    ...(import.meta.env['VITE_TURN_URL']
      ? [{
          urls: import.meta.env['VITE_TURN_URL'],
          username: import.meta.env['VITE_TURN_USERNAME'],
          credential: import.meta.env['VITE_TURN_CREDENTIAL'],
        }]
      : []),
  ],
};

export function CallOverlay({
  pairId,
  userId,
  partnerName,
  externalStart,
  onExternalStartConsumed,
}: {
  pairId: string;
  userId: string;
  partnerName: string;
  externalStart?: { kind: CallKind; nonce: number } | null;
  onExternalStartConsumed?: () => void;
}) {
  const channel = useRef<RealtimeChannel | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const localStream = useRef<MediaStream | null>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const callId = useRef<string | null>(null);
  const [state, setState] = useState<CallState>("idle");
  const [kind, setKind] = useState<CallKind>("voice");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [incomingKind, setIncomingKind] = useState<CallKind>("voice");
  const [error, setError] = useState<string | null>(null);

  const send = (payload: Omit<Signal, "userId">) => {
    void channel.current?.send({
      type: "broadcast",
      event: "signal",
      payload: { ...payload, userId },
    });
  };

  const stop = (notify = true) => {
    if (notify && callId.current) send({ callId: callId.current, kind, type: "end" });
    pc.current?.close();
    pc.current = null;
    localStream.current?.getTracks().forEach((track) => track.stop());
    localStream.current = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    callId.current = null;
    setState("idle");
    setMuted(false);
    setCameraOff(false);
    setError(null);
  };

  const ensureChannel = async () => {
    if (channel.current) return channel.current;
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) await supabase.realtime.setAuth(session.access_token);
    const ch = supabase.channel(`call:${pairId}`, { config: { private: true } });
    ch.on("broadcast", { event: "signal" }, ({ payload }) => {
      void handleSignal(payload as Signal);
    });
    channel.current = ch;
    await new Promise<void>((resolve, reject) => {
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED") resolve();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(new Error("Call connection failed"));
      });
    });
    return ch;
  };

  const preparePeer = async (callKind: CallKind, initiator: boolean) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callKind === "video",
    });
    localStream.current = stream;
    setCameraOff(callKind === "video" ? false : true);
    const peer = new RTCPeerConnection(rtcConfig);
    pc.current = peer;
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.ontrack = (event) => {
      if (remoteVideo.current) remoteVideo.current.srcObject = event.streams[0] ?? null;
    };
    peer.onicecandidate = (event) => {
      if (event.candidate && callId.current) {
        send({ callId: callId.current, kind: callKind, type: "ice", candidate: event.candidate.toJSON() });
      }
    };
    if (initiator) {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      send({ callId: callId.current!, kind: callKind, type: "offer", sdp: offer });
    }
  };

  const start = async (callKind: CallKind) => {
    if (state !== "idle") return;
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      setError("Calls aren't supported in this browser.");
      return;
    }
    try {
      setError(null);
      setKind(callKind);
      callId.current = crypto.randomUUID();
      setState("calling");
      await ensureChannel();
      await preparePeer(callKind, true);
    } catch (e) {
      stop(false);
      setError(e instanceof Error ? e.message : "Couldn’t start the call.");
    }
  };

  const accept = async () => {
    if (!callId.current) return;
    try {
      setError(null);
      await ensureChannel();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: incomingKind === "video" });
      localStream.current = stream;
      stream.getTracks().forEach((track) => pc.current?.addTrack(track, stream));
      setState("connected");
      send({ callId: callId.current, kind: incomingKind, type: "accept" });
    } catch (e) {
      send({ callId: callId.current, kind: incomingKind, type: "reject" });
      stop(false);
      setError(e instanceof Error ? e.message : "Couldn’t access your microphone/camera.");
    }
  };

  async function handleSignal(signal: Signal) {
    if (signal.userId === userId) return;
    if (signal.type === "offer") {
      if (state !== "idle") return;
      callId.current = signal.callId;
      setKind(signal.kind);
      setIncomingKind(signal.kind);
      setState("incoming");
      try {
        await ensureChannel();
        const peer = new RTCPeerConnection(rtcConfig);
        pc.current = peer;
        peer.ontrack = (event) => {
          if (remoteVideo.current) remoteVideo.current.srcObject = event.streams[0] ?? null;
        };
        peer.onicecandidate = (event) => {
          if (event.candidate && callId.current) send({ callId: callId.current, kind: signal.kind, type: "ice", candidate: event.candidate.toJSON() });
        };
        await peer.setRemoteDescription(signal.sdp!);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Incoming call failed.");
        stop(false);
      }
      return;
    }
    if (signal.callId !== callId.current) return;
    if (signal.type === "accept") {
      setState("connected");
      return;
    }
    if (signal.type === "reject" || signal.type === "end") {
      stop(false);
      return;
    }
    if (!pc.current) return;
    if (signal.type === "answer" && signal.sdp) {
      await pc.current.setRemoteDescription(signal.sdp);
    } else if (signal.type === "ice" && signal.candidate) {
      try { await pc.current.addIceCandidate(signal.candidate); } catch { /* peer may have ended */ }
    }
  }

  useEffect(() => {
    void ensureChannel().catch(() => setError("Couldn’t connect calling.") );
    return () => {
      stop(false);
      if (channel.current) void supabase.removeChannel(channel.current);
      channel.current = null;
    };
  }, [pairId, userId]);

  useEffect(() => {
    if (!externalStart) return;
    void start(externalStart.kind).finally(() => onExternalStartConsumed?.());
  }, [externalStart?.nonce]);


  // Turn the stored incoming offer into an answer after the user explicitly accepts.
  useEffect(() => {
    if (state !== "connected" || !pc.current || !localStream.current) return;
    if (pc.current.localDescription) return;
    const answer = async () => {
      const peer = pc.current!;
      const answerSdp = await peer.createAnswer();
      await peer.setLocalDescription(answerSdp);
      send({ callId: callId.current!, kind: incomingKind, type: "answer", sdp: answerSdp });
    };
    void answer();
  }, [state, incomingKind]);

  if (state === "idle" && !error) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/25 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md overflow-hidden rounded-[32px] bg-paper shadow-2xl ring-1 ring-line">
        <div className="relative aspect-[4/5] bg-cream">
          <video ref={remoteVideo} autoPlay playsInline className={`absolute inset-0 h-full w-full object-cover ${kind === "video" ? "" : "opacity-0"}`} />
          {kind === "video" && localStream.current && (
            <LocalVideo stream={localStream.current} />
          )}
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
            <div className="rounded-full bg-paper/75 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.18em] backdrop-blur">{kind} call</div>
            <button type="button" onClick={() => stop()} className="rounded-full bg-paper/75 p-2 backdrop-blur" aria-label="Close call"><X className="size-4" /></button>
          </div>
          {state !== "connected" && (
            <div className="absolute inset-0 grid place-items-center p-8 text-center">
              <div>
                <div className="mx-auto grid size-20 place-items-center rounded-full bg-rose/45 ring-1 ring-line"><Phone className="size-7 text-terra" /></div>
                <p className="mt-4 font-display text-2xl italic">{state === "incoming" ? `${partnerName} is calling` : `Calling ${partnerName}…`}</p>
                {error && <p className="mt-2 text-xs text-terra">{error}</p>}
                {state === "incoming" && <p className="mt-1 text-xs text-ink-soft">{incomingKind === "video" ? "Video call" : "Voice call"}</p>}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-center gap-3 bg-paper px-5 py-5">
          {state === "incoming" ? (
            <>
              <button type="button" onClick={() => { send({ callId: callId.current!, kind: incomingKind, type: "reject" }); stop(false); }} className="grid size-12 place-items-center rounded-full bg-cream ring-1 ring-line"><PhoneOff className="size-5 text-terra" /></button>
              <button type="button" onClick={() => void accept()} className="grid size-12 place-items-center rounded-full bg-terra text-paper"><Phone className="size-5" /></button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => { localStream.current?.getAudioTracks().forEach(t => { t.enabled = muted; }); setMuted(v => !v); }} className={`grid size-11 place-items-center rounded-full ring-1 ring-line ${muted ? "bg-terra text-paper" : "bg-cream"}`} aria-label="Toggle microphone">{muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}</button>
              {kind === "video" && <button type="button" onClick={() => { localStream.current?.getVideoTracks().forEach(t => { t.enabled = cameraOff; }); setCameraOff(v => !v); }} className={`grid size-11 place-items-center rounded-full ring-1 ring-line ${cameraOff ? "bg-terra text-paper" : "bg-cream"}`} aria-label="Toggle camera">{cameraOff ? <CameraOff className="size-4" /> : <Camera className="size-4" />}</button>}
              <button type="button" onClick={() => stop()} className="grid size-12 place-items-center rounded-full bg-terra text-paper"><PhoneOff className="size-5" /></button>
              <button type="button" className="grid size-11 place-items-center rounded-full bg-cream ring-1 ring-line" aria-label="Speaker"><Volume2 className="size-4" /></button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function LocalVideo({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay muted playsInline className="absolute bottom-4 right-4 z-10 h-28 w-20 rounded-2xl object-cover ring-2 ring-paper shadow-lg" />;
}
