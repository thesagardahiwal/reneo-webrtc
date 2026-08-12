import { useEffect, useRef } from "react";
import "./App.css";
import { useWebRTC } from "./hooks/useWebRTC";
import ConnectionStatus from "./components/ConnectionStatus";

function App() {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  const {
    localStream,
    remoteStream,
    peerConnectionRef,
    isCameraOff,
    isScreenSharing,
    isMuted,
    error,
    connectionState,
    toggleCamera,
    toggleMute,
    joinRoom,
    leaveRoom,
    startScreenShare,
    stopScreenShare,
    logConnectionStats,
  } = useWebRTC();

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  return (
    <div>
      <h1>Reneo WebRTC</h1>
      <ConnectionStatus status={connectionState} error={error} />

      <button onClick={joinRoom}>Join Room</button>
      <div>
        <button onClick={toggleMute} disabled={!localStream}>
          {isMuted ? "Unmute" : "Mute"}
        </button>

        <button onClick={toggleCamera} disabled={!localStream}>
          {isCameraOff ? "Turn Camera On" : "Turn Camera Off"}
        </button>

        <button
          disabled={!remoteStream}
          onClick={isScreenSharing ? stopScreenShare : startScreenShare}
        >
          {isScreenSharing ? "Stop Sharing" : "Share Screen"}
        </button>

        <button
          onClick={leaveRoom}
          disabled={!localStream && !peerConnectionRef.current}
        >
          Hang Up
        </button>
      </div>
      <div>
        <h2>Local</h2>
        <video ref={localVideoRef} autoPlay playsInline muted width="400" />
      </div>

      <div>
        <h2>Remote</h2>
        <video ref={remoteVideoRef} autoPlay playsInline width="400" />
      </div>

      <div>
        <button onClick={logConnectionStats}>Log Connections Stats</button>
      </div>
    </div>
  );
}

export default App;
