import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  ChevronDown,
  Maximize2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Minimize2,
  RotateCcw,
  SwitchCamera,
  Volume2,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Json, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";

export type CallKind = "voice" | "video";
type CallState = "idle" | "calling" | "incoming" | "connecting" | "connected";
type HistoryStatus = "completed" | "no_answer" | "declined" | "cancelled" | "failed";
type CallSession = {
  id: string;
  pair_id: string;
  caller_id: string;
  callee_id: string;
  kind: CallKind;
  status: "ringing" | "accepted" | "rejected" | "ended";
  offer: RTCSessionDescriptionInit | null;
  answer: RTCSessionDescriptionInit | null;
  expires_at: string;
  ended_at: string | null;
  connected_at?: string | null;
};
type IceRow = { id: string; call_id: string; sender_id: string; candidate: RTCIceCandidateInit };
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
  partnerId,
  partnerName,
  externalStart,
  onExternalStartConsumed,
}: {
  pairId: string;
  userId: string;
  partnerId: string;
  partnerName: string;
  externalStart?: { kind: CallKind; nonce: number } | null;
  onExternalStartConsumed?: () => void;
}) {
  const pc = useRef<RTCPeerConnection | null>(null),
    stream = useRef<MediaStream | null>(null),
    remoteVideo = useRef<HTMLVideoElement>(null),
    remoteAudio = useRef<HTMLAudioElement>(null),
    callSurface = useRef<HTMLDivElement>(null),
    callId = useRef<string | null>(null),
    callerId = useRef<string | null>(null),
    localIceQueue = useRef<RTCIceCandidateInit[]>([]),
    sessionReady = useRef(false);
  const stateRef = useRef<CallState>("idle"),
    kindRef = useRef<CallKind>("voice"),
    pendingIce = useRef<RTCIceCandidateInit[]>([]),
    seenIce = useRef(new Set<string>());
  const mounted = useRef(true),
    connectedAt = useRef<number | null>(null),
    historyRecorded = useRef(false),
    ending = useRef(false);
  const [state, setState] = useState<CallState>("idle"),
    [kind, setKind] = useState<CallKind>("voice"),
    [incomingKind, setIncomingKind] = useState<CallKind>("voice");
  const [muted, setMuted] = useState(false),
    [cameraOff, setCameraOff] = useState(false),
    [minimized, setMinimized] = useState(false),
    [elapsed, setElapsed] = useState(0);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null),
    [preview, setPreview] = useState(true),
    [speaker, setSpeaker] = useState(true),
    [fullScreen, setFullScreen] = useState(false),
    [connectionQuality, setConnectionQuality] = useState<"excellent" | "good" | "poor" | "unknown">(
      "unknown",
    ),
    [cameraVersion, setCameraVersion] = useState(0),
    [switchingCamera, setSwitchingCamera] = useState(false),
    [connectionNotice, setConnectionNotice] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null);
  const setCallState = (v: CallState) => {
    stateRef.current = v;
    if (mounted.current) setState(v);
  };
  const setCallKind = (v: CallKind) => {
    kindRef.current = v;
    if (mounted.current) setKind(v);
  };
  const duration = (s: number) => {
    const x = Math.max(0, Math.floor(s)),
      h = Math.floor(x / 3600),
      m = Math.floor((x % 3600) / 60),
      q = x % 60;
    return h
      ? `${h}:${String(m).padStart(2, "0")}:${String(q).padStart(2, "0")}`
      : `${m}:${String(q).padStart(2, "0")}`;
  };
  useEffect(() => {
    if (state !== "connected") return;
    const t = window.setInterval(() => {
      if (connectedAt.current) setElapsed(Math.floor((Date.now() - connectedAt.current) / 1000));
    }, 1000);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => {
    if (state !== "connected" || !pc.current) return;
    const poll = window.setInterval(async () => {
      const peer = pc.current;
      if (!peer) return;
      try {
        const stats = await peer.getStats();
        let packetsLost = 0;
        let packetsReceived = 0;
        let roundTrip = 0;
        stats.forEach((report) => {
          if (report.type === "inbound-rtp") {
            packetsLost += report.packetsLost ?? 0;
            packetsReceived += report.packetsReceived ?? 0;
          }
          if (report.type === "candidate-pair" && report.state === "succeeded") {
            roundTrip = Math.max(roundTrip, (report.currentRoundTripTime ?? 0) * 1000);
          }
        });
        const loss =
          packetsReceived + packetsLost > 0 ? packetsLost / (packetsReceived + packetsLost) : 0;
        setConnectionQuality(
          loss > 0.08 || roundTrip > 400
            ? "poor"
            : loss > 0.03 || roundTrip > 180
              ? "good"
              : "excellent",
        );
      } catch {
        setConnectionQuality("unknown");
      }
    }, 2500);
    return () => clearInterval(poll);
  }, [state]);
  useEffect(() => {
    const onFullscreen = () => setFullScreen(document.fullscreenElement === callSurface.current);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);
  const cleanup = () => {
    if (document.fullscreenElement === callSurface.current)
      void document.exitFullscreen().catch(() => {});
    pc.current?.close();
    pc.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    pendingIce.current = [];
    seenIce.current.clear();
    localIceQueue.current = [];
    sessionReady.current = false;
    callId.current = null;
    callerId.current = null;
    connectedAt.current = null;
    historyRecorded.current = false;
    ending.current = false;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    if (remoteAudio.current) remoteAudio.current.srcObject = null;
    setRemoteStream(null);
    setElapsed(0);
    setMuted(false);
    setCameraOff(false);
    setMinimized(false);
    setFullScreen(false);
    setConnectionQuality("unknown");
    setConnectionNotice(null);
    setCameraVersion(0);
    setCallState("idle");
  };
  const updateSession = async (id: string, patch: TablesUpdate<"call_sessions">) => {
    const { error } = await supabase.from("call_sessions").update(patch).eq("id", id);
    if (error) throw error;
  };
  const insertCandidate = async (id: string, candidate: RTCIceCandidateInit) => {
    const { error } = await supabase
      .from("call_ice_candidates")
      .insert({ call_id: id, sender_id: userId, candidate: candidate as unknown as Json });
    if (error) console.warn("Jiv ICE candidate", error.message);
  };
  const addCandidate = async (id: string, candidate: RTCIceCandidate) => {
    const data = candidate.toJSON();
    if (!sessionReady.current) {
      localIceQueue.current.push(data);
      return;
    }
    await insertCandidate(id, data);
  };
  const flushLocalIce = async (id: string) => {
    const q = localIceQueue.current.splice(0);
    for (const c of q) await insertCandidate(id, c);
  };
  const flushIce = async () => {
    if (!pc.current?.remoteDescription) return;
    const q = pendingIce.current.splice(0);
    for (const c of q) {
      try {
        await pc.current.addIceCandidate(c);
      } catch {
        continue;
      }
    }
  };
  const loadCandidates = async (id: string) => {
    const { data } = await supabase
      .from("call_ice_candidates")
      .select("id,call_id,sender_id,candidate")
      .eq("call_id", id)
      .neq("sender_id", userId)
      .order("created_at");
    for (const r of (data ?? []) as IceRow[]) {
      if (seenIce.current.has(r.id)) continue;
      seenIce.current.add(r.id);
      if (pc.current?.remoteDescription) {
        try {
          await pc.current.addIceCandidate(r.candidate);
        } catch {
          continue;
        }
      } else pendingIce.current.push(r.candidate);
    }
    await flushIce();
  };
  const recordHistory = async (status: HistoryStatus) => {
    const id = callId.current;
    if (!id || historyRecorded.current || callerId.current !== userId) return;
    historyRecorded.current = true;
    const secs = connectedAt.current ? Math.floor((Date.now() - connectedAt.current) / 1000) : 0;
    const label = kindRef.current === "video" ? "Video" : "Voice";
    const body =
      status === "completed"
        ? `${label} call`
        : status === "declined"
          ? `${label} call declined`
          : status === "cancelled"
            ? `${label} call cancelled`
            : status === "no_answer"
              ? `Missed ${label.toLowerCase()} call`
              : `${label} call failed`;
    const { error } = await supabase.from("messages").insert({
      pair_id: pairId,
      sender_id: userId,
      body,
      reply_to_id: null,
      media_path: null,
      media_type: null,
      media_name: null,
      expires_at: null,
      message_kind: "system",
      metadata: {
        callId: id,
        callKind: kindRef.current,
        callStatus: status,
        durationSeconds: secs,
        callerId: callerId.current,
        partnerId,
        partnerName,
      },
    } as TablesInsert<"messages">);
    if (error && !error.message.toLowerCase().includes("duplicate"))
      console.warn("Jiv call history", error.message);
  };
  const finish = async (status: HistoryStatus) => {
    if (ending.current) return;
    ending.current = true;
    const id = callId.current;
    if (id) {
      try {
        await updateSession(id, {
          status: status === "declined" ? "rejected" : "ended",
          ended_at: new Date().toISOString(),
        });
      } catch (error) {
        console.debug("Jiv call end", error);
      }
      await recordHistory(status);
    }
    cleanup();
  };
  const createPeer = async (callKind: CallKind, getMedia: boolean) => {
    const peer = new RTCPeerConnection(rtcConfig);
    pc.current = peer;
    if (getMedia) {
      const local = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callKind === "video",
      });
      stream.current = local;
      local.getTracks().forEach((t) => peer.addTrack(t, local));
      setCameraOff(callKind !== "video");
    }
    peer.ontrack = (e) => {
      const s = e.streams[0] ?? null;
      if (!s) return;
      setRemoteStream(s);
      if (callKind === "video") {
        if (remoteVideo.current) remoteVideo.current.srcObject = s;
      } else if (remoteAudio.current) {
        remoteAudio.current.srcObject = s;
        remoteAudio.current.volume = speaker ? 1 : 0;
        void remoteAudio.current.play().catch(() => {});
      }
    };
    peer.onicecandidate = (e) => {
      if (e.candidate && callId.current) void addCandidate(callId.current, e.candidate);
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") {
        if (!connectedAt.current) connectedAt.current = Date.now();
        setCallState("connected");
        setConnectionNotice(null);
        setError(null);
      }
      if (peer.connectionState === "disconnected" && stateRef.current === "connected") {
        setConnectionNotice("Connection interrupted · trying to recover…");
      }
      if (
        ["failed", "closed"].includes(peer.connectionState) &&
        stateRef.current !== "idle" &&
        !ending.current
      ) {
        setError("The connection was lost. Ending safely…");
        void finish("failed");
      }
    };
    return peer;
  };
  const start = async (callKind: CallKind) => {
    if (stateRef.current !== "idle") return;
    const id = crypto.randomUUID();
    callId.current = id;
    callerId.current = userId;
    sessionReady.current = false;
    try {
      setError(null);
      setCallKind(callKind);
      setConnectionNotice(null);
      setCallState("calling");
      setMinimized(false);
      setFullScreen(false);
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection)
        throw new Error("Calls aren't supported in this browser.");
      const peer = await createPeer(callKind, true);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const { data, error } = await supabase
        .from("call_sessions")
        .insert({
          id,
          pair_id: pairId,
          caller_id: userId,
          callee_id: partnerId,
          kind: callKind,
          status: "ringing",
          offer: offer as unknown as Json,
        })
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Couldn’t start the call.");
      sessionReady.current = true;
      await flushLocalIce(id);
      await loadCandidates(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t start the call.");
      await recordHistory("failed");
      cleanup();
    }
  };
  const accept = async () => {
    const id = callId.current;
    if (!id || !pc.current) return;
    try {
      setError(null);
      setCallState("connecting");
      const local = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: incomingKind === "video",
      });
      stream.current = local;
      local.getTracks().forEach((t) => pc.current?.addTrack(t, local));
      setCameraOff(incomingKind !== "video");
      const answer = await pc.current.createAnswer();
      await pc.current.setLocalDescription(answer);
      await updateSession(id, {
        answer: answer as unknown as Json,
        status: "accepted",
        connected_at: new Date().toISOString(),
      } as TablesUpdate<"call_sessions">);
      await loadCandidates(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t access your microphone/camera.");
      await finish("failed");
    }
  };
  const switchCamera = async () => {
    if (kindRef.current !== "video" || !stream.current || !pc.current || switchingCamera) return;
    setSwitchingCamera(true);
    setError(null);
    try {
      const oldTrack = stream.current.getVideoTracks()[0];
      if (!oldTrack) throw new Error("Camera is not available.");
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter((d) => d.kind === "videoinput");
      if (cameras.length < 2) throw new Error("Only one camera is available on this device.");

      const currentId = oldTrack.getSettings().deviceId;
      const currentFacing = oldTrack.getSettings().facingMode;
      const currentDevice = cameras.find((d) => d.deviceId === currentId);
      const currentLabel = currentDevice?.label.toLowerCase() ?? "";
      const currentLooksBack = /back|rear|environment|world/.test(currentLabel);
      const currentLooksFront = /front|user|facetime|selfie/.test(currentLabel);
      const targetFacing =
        currentFacing === "environment" || currentLooksBack
          ? "user"
          : currentFacing === "user" || currentLooksFront
            ? "environment"
            : "environment";
      const isTargetLabel = (label: string) => {
        const value = label.toLowerCase();
        return targetFacing === "environment"
          ? /back|rear|environment|world/.test(value)
          : /front|user|facetime|selfie/.test(value);
      };

      const candidates = cameras.filter((d) => d.deviceId !== currentId);
      const targetDevice = candidates.find((d) => isTargetLabel(d.label));
      let nextStream: MediaStream | null = null;

      if (targetDevice?.deviceId) {
        try {
          nextStream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: targetDevice.deviceId } },
            audio: false,
          });
        } catch {
          nextStream = null;
        }
      }

      if (!nextStream) {
        try {
          nextStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { exact: targetFacing } },
            audio: false,
          });
        } catch {
          nextStream = null;
        }
      }

      let nextTrack = nextStream?.getVideoTracks()[0] ?? null;
      if (nextTrack?.getSettings().deviceId === currentId) {
        nextStream?.getTracks().forEach((t) => t.stop());
        nextStream = null;
        nextTrack = null;
      }

      if (!nextTrack) {
        const fallback = candidates[0];
        if (!fallback?.deviceId) throw new Error("Couldn’t find another camera.");
        nextStream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: fallback.deviceId } },
          audio: false,
        });
        nextTrack = nextStream.getVideoTracks()[0] ?? null;
      }

      const sender = pc.current.getSenders().find((s) => s.track?.kind === "video");
      if (!nextTrack || !sender || nextTrack.getSettings().deviceId === currentId) {
        nextStream?.getTracks().forEach((t) => t.stop());
        throw new Error("Couldn’t switch to another camera.");
      }

      await sender.replaceTrack(nextTrack);
      stream.current.removeTrack(oldTrack);
      oldTrack.stop();
      stream.current.addTrack(nextTrack);
      setCameraOff(false);
      setCameraVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t switch camera");
    } finally {
      setSwitchingCamera(false);
    }
  };
  const toggleFullscreen = async () => {
    if (kindRef.current !== "video" || !callSurface.current) return;
    setError(null);
    try {
      if (document.fullscreenElement === callSurface.current) {
        await document.exitFullscreen();
        return;
      }
      if (document.fullscreenElement) await document.exitFullscreen();
      if (callSurface.current.requestFullscreen) await callSurface.current.requestFullscreen();
      else setFullScreen((v) => !v);
    } catch {
      setFullScreen((v) => !v);
    }
  };
  const reject = () => void finish("declined");
  useEffect(() => {
    mounted.current = true;
    const poll = window.setInterval(async () => {
      try {
        if (stateRef.current === "calling" && callId.current) {
          const { data } = await supabase
            .from("call_sessions")
            .select("*")
            .eq("id", callId.current)
            .maybeSingle();
          if (!data) return;
          const s = data as CallSession;
          if (s.status === "rejected") {
            await recordHistory("declined");
            cleanup();
            return;
          }
          if (s.status === "ended" || new Date(s.expires_at) <= new Date()) {
            await recordHistory("no_answer");
            cleanup();
            return;
          }
          if (s.answer && pc.current?.remoteDescription === null) {
            setCallState("connecting");
            await pc.current.setRemoteDescription(s.answer);
            await flushIce();
          }
          await loadCandidates(s.id);
        } else if (stateRef.current === "incoming" && callId.current)
          await loadCandidates(callId.current);
        else if (stateRef.current === "connected" && callId.current) {
          const { data } = await supabase
            .from("call_sessions")
            .select("status")
            .eq("id", callId.current)
            .maybeSingle();
          if (data?.status === "ended" || data?.status === "rejected") {
            await recordHistory("completed");
            cleanup();
            return;
          }
          await loadCandidates(callId.current);
        } else if (stateRef.current === "idle") {
          const { data } = await supabase
            .from("call_sessions")
            .select("*")
            .eq("pair_id", pairId)
            .eq("callee_id", userId)
            .eq("status", "ringing")
            .gt("expires_at", new Date().toISOString())
            .order("created_at", { ascending: false })
            .limit(1);
          const s = data?.[0] as CallSession | undefined;
          if (!s?.offer) return;
          callId.current = s.id;
          callerId.current = s.caller_id;
          sessionReady.current = true;
          setCallKind(s.kind);
          setIncomingKind(s.kind);
          setCallState("incoming");
          const peer = await createPeer(s.kind, false);
          await peer.setRemoteDescription(s.offer);
          await loadCandidates(s.id);
        }
      } catch (e) {
        if (stateRef.current !== "idle" && mounted.current)
          setError(e instanceof Error ? e.message : "Call signaling failed");
      }
    }, 700);
    return () => {
      mounted.current = false;
      clearInterval(poll);
      if (stateRef.current !== "idle") void finish("cancelled");
    };
  }, [pairId, userId, partnerId]);
  useEffect(() => {
    if (externalStart) void start(externalStart.kind).finally(() => onExternalStartConsumed?.());
  }, [externalStart?.nonce]);
  useEffect(() => {
    const targets = [remoteVideo.current, remoteAudio.current].filter(
      Boolean,
    ) as HTMLMediaElement[];
    for (const v of targets) v.volume = speaker ? 1 : 0;
  }, [speaker, remoteStream]);
  if (state === "idle" && !error) return null;
  if (minimized && state !== "incoming")
    return (
      <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-[90] w-[min(330px,calc(100vw-2rem))]">
        <div className="flex items-center gap-3 rounded-[24px] bg-paper/95 p-3 shadow-2xl ring-1 ring-line/70 backdrop-blur-xl">
          <div className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-rose/35">
            {kind === "video" && remoteStream ? (
              <video
                ref={(n) => {
                  if (n) n.srcObject = remoteStream;
                }}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />
            ) : (
              <Phone className="size-5 text-terra" />
            )}
          </div>
          <button onClick={() => setMinimized(false)} className="min-w-0 grow text-left">
            <p className="truncate font-display text-base italic">{partnerName}</p>
            <p className="font-mono text-[9px] uppercase tracking-[.16em] text-ink-soft">
              {state === "connected" ? duration(elapsed) : state}
              {state === "connected" && connectionQuality !== "unknown"
                ? ` · ${connectionQuality}`
                : ""}
            </p>
          </button>
          <button
            onClick={() => setMinimized(false)}
            aria-label="Expand call"
            className="grid size-9 place-items-center rounded-full bg-cream ring-1 ring-line"
          >
            <Maximize2 className="size-3.5" />
          </button>
          <button
            onClick={() => void finish("cancelled")}
            aria-label="End call"
            className="grid size-9 place-items-center rounded-full bg-terra text-paper"
          >
            <PhoneOff className="size-3.5" />
          </button>
        </div>
      </div>
    );
  const videoMode = kind === "video";
  return (
    <div
      className={`fixed inset-0 z-[80] flex items-center justify-center bg-ink/25 backdrop-blur-md ${fullScreen && videoMode ? "p-0" : "p-3 sm:p-5"}`}
    >
      <div
        ref={callSurface}
        className={`relative flex w-full flex-col overflow-hidden bg-paper shadow-2xl ring-1 ring-line ${fullScreen && videoMode ? "h-[100dvh] max-w-none rounded-none" : "rounded-[30px] max-w-2xl"}`}
      >
        <div
          className={`relative min-h-0 flex-1 bg-cream ${fullScreen && videoMode ? "h-full" : "aspect-video"}`}
        >
          {videoMode ? (
            <video
              ref={remoteVideo}
              autoPlay
              playsInline
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 grid place-items-center bg-paper">
              <div className="text-center">
                <div className="mx-auto grid size-28 place-items-center rounded-full bg-rose/45 ring-1 ring-line">
                  <Phone className="size-8 text-terra" />
                </div>
                <p className="mt-5 font-display text-3xl italic">{partnerName}</p>
                <p className="mt-2 font-mono text-[10px] uppercase tracking-[.22em] text-ink-soft">
                  {state === "connected"
                    ? duration(elapsed)
                    : state === "connecting"
                      ? "connecting…"
                      : state === "incoming"
                        ? "incoming call"
                        : "calling…"}
                </p>
              </div>
            </div>
          )}
          {videoMode && state !== "connected" && (
            <div className="absolute inset-0 grid place-items-center bg-paper/90 px-6 text-center">
              <div>
                <div className="text-2xl">🎥</div>
                <p className="mt-3 font-display text-2xl italic">
                  {state === "incoming" ? `${partnerName} is calling` : `Calling ${partnerName}…`}
                </p>
                <p className="mt-2 font-mono text-[9px] uppercase tracking-[.18em] text-ink-soft">
                  {state === "incoming" ? "Tap accept to join" : "Waiting for them to answer"}
                </p>
              </div>
            </div>
          )}
          {videoMode && stream.current && preview && (
            <LocalVideo
              key={cameraVersion}
              stream={stream.current}
              onToggle={() => setPreview(false)}
            />
          )}
          <audio
            ref={remoteAudio}
            autoPlay
            playsInline
            aria-label="Call audio"
            className="hidden"
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-3 sm:p-4">
            <div className="pointer-events-auto flex items-center gap-2">
              <span className="rounded-full bg-paper/75 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[.18em] shadow-sm backdrop-blur">
                {kind} · {state === "connected" ? duration(elapsed) : state}
              </span>
              {state === "connected" && (
                <span
                  className="hidden rounded-full bg-paper/75 px-2.5 py-1.5 font-mono text-[8px] uppercase tracking-[.14em] shadow-sm backdrop-blur sm:inline-flex"
                  title="Live connection quality"
                >
                  <span className="mr-1.5">●</span>
                  {connectionQuality === "excellent"
                    ? "Excellent"
                    : connectionQuality === "good"
                      ? "Good"
                      : connectionQuality === "poor"
                        ? "Poor"
                        : "Checking"}
                </span>
              )}
            </div>
            <div className="pointer-events-auto flex gap-2">
              {state !== "incoming" && (
                <button
                  onClick={() => setMinimized(true)}
                  aria-label="Minimize call"
                  title="Minimize call"
                  className="grid size-9 place-items-center rounded-full bg-paper/80 shadow-sm backdrop-blur transition-transform active:scale-95"
                >
                  <ChevronDown className="size-4" />
                </button>
              )}
              {videoMode && (
                <button
                  onClick={() => void toggleFullscreen()}
                  aria-label={fullScreen ? "Exit full screen" : "Full screen"}
                  title={fullScreen ? "Exit full screen" : "Full screen"}
                  className="grid size-9 place-items-center rounded-full bg-paper/80 shadow-sm backdrop-blur transition-transform active:scale-95"
                >
                  {fullScreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                </button>
              )}
              <button
                onClick={() => void finish(state === "calling" ? "cancelled" : "completed")}
                aria-label="Close call"
                title="Close call"
                className="grid size-9 place-items-center rounded-full bg-paper/80 shadow-sm backdrop-blur transition-transform active:scale-95"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          {connectionNotice && !error && (
            <div className="absolute bottom-3 left-3 right-3 z-20 rounded-2xl bg-paper/90 px-3 py-2 text-center font-mono text-[9px] uppercase tracking-[.14em] text-ink-soft shadow-lg ring-1 ring-line/70 backdrop-blur">
              {connectionNotice}
            </div>
          )}
          {error && (
            <div className="absolute bottom-3 left-3 right-3 z-20 rounded-2xl bg-paper/95 px-3 py-2 text-center text-xs text-terra shadow-lg ring-1 ring-line/70">
              {error}
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 bg-paper px-4 py-4 sm:gap-3 sm:px-5 sm:py-5">
          {state === "incoming" ? (
            <>
              <button
                onClick={reject}
                aria-label="Decline call"
                title="Decline call"
                className="grid size-12 place-items-center rounded-full bg-cream ring-1 ring-line transition-transform active:scale-95"
              >
                <PhoneOff className="size-5 text-terra" />
              </button>
              <button
                onClick={() => void accept()}
                aria-label="Accept call"
                title="Accept call"
                className="grid size-12 place-items-center rounded-full bg-terra text-paper shadow-lg transition-transform active:scale-95"
              >
                <Phone className="size-5" />
              </button>
            </>
          ) : (
            <>
              <Control
                active={!muted}
                label={muted ? "Unmute" : "Mute"}
                onClick={() => {
                  stream.current?.getAudioTracks().forEach((t) => (t.enabled = muted));
                  setMuted((v) => !v);
                }}
              >
                {muted ? <MicOff /> : <Mic />}
              </Control>
              {videoMode && (
                <Control
                  active={!cameraOff}
                  label={cameraOff ? "Camera on" : "Camera off"}
                  onClick={() => {
                    stream.current?.getVideoTracks().forEach((t) => (t.enabled = cameraOff));
                    setCameraOff((v) => !v);
                  }}
                >
                  {cameraOff ? <CameraOff /> : <Camera />}
                </Control>
              )}
              {videoMode && (
                <Control
                  active={!switchingCamera}
                  label={switchingCamera ? "Switching camera" : "Switch camera"}
                  onClick={() => void switchCamera()}
                >
                  {switchingCamera ? <span className="text-[10px]">…</span> : <SwitchCamera />}
                </Control>
              )}
              <button
                onClick={() => void finish(state === "calling" ? "cancelled" : "completed")}
                aria-label="End call"
                title="End call"
                className="grid size-[52px] place-items-center rounded-full bg-terra text-paper shadow-lg transition-transform active:scale-95"
              >
                <PhoneOff className="size-5" />
              </button>
              <Control
                active={speaker}
                label={speaker ? "Speaker on" : "Speaker off"}
                onClick={() => setSpeaker((v) => !v)}
              >
                <Volume2 />
              </Control>
              {videoMode && (
                <Control
                  active={preview}
                  label={preview ? "Hide your preview" : "Show your preview"}
                  onClick={() => setPreview((v) => !v)}
                >
                  <RotateCcw />
                </Control>
              )}
              {videoMode && (
                <Control
                  active={fullScreen}
                  label={fullScreen ? "Exit full screen" : "Full screen"}
                  onClick={() => void toggleFullscreen()}
                >
                  {fullScreen ? <Minimize2 /> : <Maximize2 />}
                </Control>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
function Control({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid size-11 place-items-center rounded-full ring-1 ring-line transition-transform active:scale-95 ${active ? "bg-cream text-ink-soft" : "bg-terra text-paper"}`}
    >
      {children}
    </button>
  );
}
function LocalVideo({ stream, onToggle }: { stream: MediaStream; onToggle: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
      void ref.current.play().catch(() => {});
    }
  }, [stream]);
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label="Hide your preview"
      title="Hide your preview"
      className="absolute bottom-3 right-3 z-10 h-32 w-24 overflow-hidden rounded-2xl bg-ink shadow-xl ring-2 ring-paper transition-transform active:scale-95 sm:h-40 sm:w-28"
    >
      <video ref={ref} autoPlay muted playsInline className="h-full w-full object-cover" />
    </button>
  );
}
