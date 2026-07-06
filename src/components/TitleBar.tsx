export function TitleBar() {
  return (
    <div className="titlebar">
      <div className="titlebar-left">
        <h1 className="wm">LOCAL SKILLS</h1>
        <span className="port-status" title="本机服务状态">
          <span className="port-live" />
          ready
        </span>
      </div>
    </div>
  );
}
