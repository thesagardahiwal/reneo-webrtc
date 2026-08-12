function ConnectionStatus({ status, error }) {
  const labels = {
    ready: "Ready",
    connecting: "Connecting...",
    connected: "Connected",
    reconnecting: "Reconnecting...",
    disconnected: "Disconnected",
    failed: "Connection failed",
  };

  return (
    <div>
      <strong>{labels[status] ?? "Join room to start"}</strong>

      {error && <p>{error}</p>}
    </div>
  );
}

export default ConnectionStatus;
