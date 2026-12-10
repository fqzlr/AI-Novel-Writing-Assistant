import { useLocation } from "react-router-dom";
import { NotificationsView, RecordsView } from "./RecordsView";

export function RecordsScreen() {
  const location = useLocation();
  const isFollowUps = location.pathname.startsWith("/auto-director/follow-ups");

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-5">
      {isFollowUps ? <NotificationsView /> : <RecordsView />}
    </div>
  );
}
