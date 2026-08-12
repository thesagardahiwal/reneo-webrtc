import { useEffect, useRef } from "react";
import "./App.css";
import { useWebRTC } from "./hooks/useWebRTC";

const getConnectionLabel = (state) => {
  switch (state) {
    case "new":
      return "Ready";

    case "connecting":
      return "Connecting...";

    case "connected":
      return "Connected";

    case "disconnected":
      return "Disconnected";

    case "failed":
      return "Connection failed";

    case "closed":
      return "Call ended";

    default:
      return "Unknown";
  }
};

function App() {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  const {
    localStream,
    remoteStream,
    isCameraOff,
    isMuted,
    toggleCamera,
    toggleMute,
    joinRoom,
    leaveRoom,
    error,
    connectionState,
  } = useWebRTC();

  const connectionLabel = getConnectionLabel(connectionState);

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
      <p>Connection: {connectionLabel}</p>

      {error && <p>{error}</p>}

      <button onClick={joinRoom}>Join Room</button>
      <div>
        <button onClick={toggleMute}>{isMuted ? "Unmute" : "Mute"}</button>

        <button onClick={toggleCamera}>
          {isCameraOff ? "Turn Camera On" : "Turn Camera Off"}
        </button>

        <button onClick={leaveRoom}>Hang Up</button>
      </div>
      <div>
        <h2>Local</h2>
        <video ref={localVideoRef} autoPlay playsInline muted width="400" />
      </div>

      <div>
        <h2>Remote</h2>
        <video ref={remoteVideoRef} autoPlay playsInline width="400" />
      </div>
    </div>
  );
}

export default App;
