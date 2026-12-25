interface UpdateNoticeProps {
  version: string;
  onNotes: () => void;
  onInstall: () => void;
  onLater: () => void;
}

/** A bar that tells a new version is downloaded, without getting in the way of the part. */
export default function UpdateNotice({ version, onNotes, onInstall, onLater }: UpdateNoticeProps) {
  return (
    <div className="update" role="status">
      <span>Version {version} is ready. Restarting closes the open parts; otherwise it is installed when you quit.</span>
      <button className="ghost small" onClick={onNotes}>What’s new</button>
      <button className="ghost small" onClick={onInstall}>Restart now</button>
      <button className="ghost small" onClick={onLater}>Later</button>
    </div>
  );
}
