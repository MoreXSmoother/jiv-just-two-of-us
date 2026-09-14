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
    ...(import.meta.env["VITE_TURN_URL"]
      ? [
          {
            urls: import.meta.env["VITE_TURN_URL"],
            username: import.meta.env["VITE_TURN_USERNAME"],
            credential: import.meta.env["VITE_TURN_CREDENTIAL"],
          },
        ]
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
  const channelPromise = useRef<Promise<RealtimeChannel> | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const localStream = useRef<MediaStream | null>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const callId = useRef<string | null>(null);
  const stateRef = useRef<CallState>("idle");
  const kindRef = useRef<CallKind>("voice");
  const incomingKindRef = useRef<CallKind>("voice");
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const mounted = useRef(true);
  const [state, setState] = useState<CallState>("idle");
  const [kind, setKind] = useState<CallKind>("voice");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [incomingKind, setIncomingKind] = useState<CallKind>("voice");
  const [error, setError] = useState<string | null>(null);

  const updateState = (next: CallState) => {
    stateRef.current = next;
    if (mounted.current) setState(next);
  };

  const updateKind = (next: CallKind) => {
    kindRef.current = next;
    if (mounted.current) setKind(next);
  };

  const updateIncomingKind = (next: CallKind) => {
    incomingKindRef.current = next;
    if (mounted.current) setIncomingKind(next);
  };

  const send = async (payload: Omit<Signal, "userId">, retries = 2) => {
    const ch = channel.current;
    if (!ch) return false;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const result = await ch.send({
          type: "broadcast",
          event: "signal",
          payload: { ...payload, userId },
        });
        if (result === "ok") return true;
      } catch {
        // Retry below. A private Broadcast send can fail while the socket is reconnecting.
      }
      if (attempt < retries)
        await new Promise((resolve) => window.setTimeout(resolve, 250 * (attempt + 1)));
    }
    return false;
  };

  const stop = (notify = true) => {
    const currentCallId = callId.current;
    if (notify && currentCallId) {
      void send({ callId: currentCallId, kind: kindRef.current, type: "end" }, 1);
    }
    pc.current?.close();
    pc.current = null;
    localStream.current?.getTracks().forEach((track) => track.stop());
    localStream.current = null;
    pendingIce.current = [];
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    callId.current = null;
    updateState("idle");
    if (mounted.current) {
      setMuted(false);
      setCameraOff(false);
      setError(null);
    }
  };

  const ensureChannel = async () => {
    if (channel.current) return channel.current;
    if (channelPromise.current) return channelPromise.current;
    channelPromise.current = (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Not authenticated");
      await supabase.realtime.setAuth(session.access_token);
      const ch = supabase.channel(`call:${pairId}`, {
        config: { private: true, broadcast: { ack: true } },
      });
      ch.on("broadcast", { event: "signal" }, ({ payload }) => {
        void handleSignal(payload as Signal);
      });
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        ch.subscribe((status, err) => {
          if (status === "SUBSCRIBED" && !settled) {
            settled = true;
            resolve();
          } else if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !settled) {
            settled = true;
            reject(err instanceof Error ? err : new Error("Call connection failed"));
          }
        });
      });
      channel.current = ch;
      return ch;
    })();
    try {
      return await channelPromise.current;
    } catch (e) {
      channelPromise.current = null;
      throw e;
    }
  };

  const flushIce = async () => {
    const peer = pc.current;
    if (!peer?.remoteDescription) return;
    const candidates = pendingIce.current.splice(0);
    for (const candidate of candidates) {
      try {
        await peer.addIceCandidate(candidate);
      } catch {
        // Ignore candidates that arrive after the peer has ended.
      }
    }
  };

  const preparePeer = async (callKind: CallKind) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callKind === "video",
    });
    localStream.current = stream;
    if (mounted.current) setCameraOff(callKind !== "video");
    const peer = new RTCPeerConnection(rtcConfig);
    pc.current = peer;
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.ontrack = (event) => {
      if (remoteVideo.current) remoteVideo.current.srcObject = event.streams[0] ?? null;
    };
    peer.onicecandidate = (event) => {
      if (event.candidate && callId.current) {
        void send(
          {
            callId: callId.current,
            kind: kindRef.current,
            type: "ice",
            candidate: event.candidate.toJSON(),
          },
          1,
        );
      }
    };
    return peer;
  };

  const start = async (callKind: CallKind) => {
    if (stateRef.current !== "idle") return;
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      setError("Calls aren't supported in this browser.");
      return;
    }
    try {
      setError(null);
      updateKind(callKind);
      callId.current = crypto.randomUUID();
      updateState("calling");
      await ensureChannel();
      const peer = await preparePeer(callKind);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const sent = await send(
        { callId: callId.current, kind: callKind, type: "offer", sdp: offer },
        5,
      );
      if (!sent) throw new Error("Couldn’t reach the other person. Please try again.");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Couldn’t start the call.";
      stop(false);
      setError(message);
    }
  };

  const accept = async () => {
    const currentCallId = callId.current;
    if (!currentCallId || !pc.current) return;
    try {
      setError(null);
      await ensureChannel();
      const callKind = incomingKindRef.current;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callKind === "video",
      });
      localStream.current = stream;
      stream.getTracks().forEach((track) => pc.current?.addTrack(track, stream));
      updateState("connected");
      const accepted = await send({ callId: currentCallId, kind: callKind, type: "accept" }, 3);
      if (!accepted) throw new Error("Couldn’t notify the caller.");
    } catch (e) {
      void send({ callId: currentCallId, kind: incomingKindRef.current, type: "reject" }, 1);
      stop(false);
      setError(e instanceof Error ? e.message : "Couldn’t access your microphone/camera.");
    }
  };

  async function handleSignal(signal: Signal) {
    if (signal.userId === userId || !signal.callId) return;
    if (signal.type === "offer") {
      if (stateRef.current !== "idle") return;
      callId.current = signal.callId;
      updateKind(signal.kind);
      updateIncomingKind(signal.kind);
      pendingIce.current = [];
      try {
        const peer = await ensureChannel().then(() => new RTCPeerConnection(rtcConfig));
        pc.current = peer;
        peer.ontrack = (event) => {
          if (remoteVideo.current) remoteVideo.current.srcObject = event.streams[0] ?? null;
        };
        peer.onicecandidate = (event) => {
          if (event.candidate && callId.current) {
            void send(
              {
                callId: callId.current,
                kind: signal.kind,
                type: "ice",
                candidate: event.candidate.toJSON(),
              },
              1,
            );
          }
        };
        await peer.setRemoteDescription(signal.sdp!);
        await flushIce();
        updateState("incoming");
      } catch (e) {
        stop(false);
        setError(e instanceof Error ? e.message : "Incoming call failed.");
      }
      return;
    }
    if (signal.callId !== callId.current) return;
    if (signal.type === "accept") {
      updateState("connected");
      return;
    }
    if (signal.type === "reject" || signal.type === "end") {
      stop(false);
      return;
    }
    if (signal.type === "ice" && signal.candidate && !pc.current) {
      pendingIce.current.push(signal.candidate);
      return;
    }
    if (!pc.current) return;
    if (signal.type === "answer" && signal.sdp) {
      await pc.current.setRemoteDescription(signal.sdp);
      await flushIce();
    } else if (signal.type === "ice" && signal.candidate) {
      if (pc.current.remoteDescription) {
        try {
          await pc.current.addIceCandidate(signal.candidate);
        } catch {
          // Peer may have ended between the signal and candidate.
        }
      } else {
        pendingIce.current.push(signal.candidate);
      }
    }
  }

  useEffect(() => {
    mounted.current = true;
    let retryTimer: number | undefined;
    const connect = async () => {
      try {
        await ensureChannel();
      } catch {
        // Do not show a call error just because the background signaling channel is reconnecting.
        if (mounted.current) retryTimer = window.setTimeout(() => void connect(), 2000);
      }
    };
    void connect();
    return () => {
      mounted.current = false;
      if (retryTimer) window.clearTimeout(retryTimer);
      stop(false);
      if (channel.current) void supabase.removeChannel(channel.current);
      channel.current = null;
      channelPromise.current = null;
    };
  }, [pairId, userId]);

  useEffect(() => {
    if (!externalStart) return;
    void start(externalStart.kind).finally(() => onExternalStartConsumed?.());
  }, [externalStart?.nonce]);

  useEffect(() => {
    if (state !== "connected" || !pc.current || !localStream.current) return;
    if (pc.current.localDescription) return;
    const answer = async () => {
      const peer = pc.current!;
      const answerSdp = await peer.createAnswer();
      await peer.setLocalDescription(answerSdp);
      if (callId.current) {
        await send(
          { callId: callId.current, kind: incomingKindRef.current, type: "answer", sdp: answerSdp },
          3,
        );
      }
    };
    void answer();
  }, [state, incomingKind]);

  if (state === "idle" && !error) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/25 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md overflow-hidden rounded-[32px] bg-paper shadow-2xl ring-1 ring-line">
        <div className="relative aspect-[4/5] bg-cream">
          <video
            ref={remoteVideo}
            autoPlay
            playsInline
            className={`absolute inset-0 h-full w-full object-cover ${kind === "video" ? "" : "opacity-0"}`}
          />
          {kind === "video" && localStream.current && <LocalVideo stream={localStream.current} />}
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
            <div className="rounded-full bg-paper/75 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.18em] backdrop-blur">
              {kind} call
            </div>
            <button
              type="button"
              onClick={() => stop()}
              className="rounded-full bg-paper/75 p-2 backdrop-blur"
              aria-label="Close call"
            >
              <X className="size-4" />
            </button>
          </div>
          {state !== "connected" && (
            <div className="absolute inset-0 grid place-items-center p-8 text-center">
              <div>
                <div className="mx-auto grid size-20 place-items-center rounded-full bg-rose/45 ring-1 ring-line">
                  <Phone className="size-7 text-terra" />
                </div>
                <p className="mt-4 font-display text-2xl italic">
                  {state === "incoming" ? `${partnerName} is calling` : `Calling ${partnerName}…`}
                </p>
                {error && <p className="mt-2 text-xs text-terra">{error}</p>}
                {state === "incoming" && (
                  <p className="mt-1 text-xs text-ink-soft">
                    {incomingKind === "video" ? "Video call" : "Voice call"}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-center gap-3 bg-paper px-5 py-5">
          {state === "incoming" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  void send(
                    { callId: callId.current!, kind: incomingKindRef.current, type: "reject" },
                    1,
                  );
                  stop(false);
                }}
                className="grid size-12 place-items-center rounded-full bg-cream ring-1 ring-line"
              >
                <PhoneOff className="size-5 text-terra" />
              </button>
              <button
                type="button"
                onClick={() => void accept()}
                className="grid size-12 place-items-center rounded-full bg-terra text-paper"
              >
                <Phone className="size-5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  localStream.current?.getAudioTracks().forEach((t) => {
                    t.enabled = muted;
                  });
                  setMuted((v) => !v);
                }}
                className={`grid size-11 place-items-center rounded-full ring-1 ring-line ${muted ? "bg-terra text-paper" : "bg-cream"}`}
                aria-label="Toggle microphone"
              >
                {muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              </button>
              {kind === "video" && (
                <button
                  type="button"
                  onClick={() => {
                    localStream.current?.getVideoTracks().forEach((t) => {
                      t.enabled = cameraOff;
                    });
                    setCameraOff((v) => !v);
                  }}
                  className={`grid size-11 place-items-center rounded-full ring-1 ring-line ${cameraOff ? "bg-terra text-paper" : "bg-cream"}`}
                  aria-label="Toggle camera"
                >
                  {cameraOff ? <CameraOff className="size-4" /> : <Camera className="size-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => stop()}
                className="grid size-12 place-items-center rounded-full bg-terra text-paper"
              >
                <PhoneOff className="size-5" />
              </button>
              <button
                type="button"
                className="grid size-11 place-items-center rounded-full bg-cream ring-1 ring-line"
                aria-label="Speaker"
              >
                <Volume2 className="size-4" />
              </button>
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
  return (
    <video
      ref={ref}
      autoPlay
      muted
      playsInline
      className="absolute bottom-4 right-4 z-10 h-28 w-20 rounded-2xl object-cover ring-2 ring-paper shadow-lg"
    />
  );
}
