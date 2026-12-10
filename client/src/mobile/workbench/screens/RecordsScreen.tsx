import { useLocation } from "react-router-dom";
import { NotificationsView, RecordsView } from "./RecordsView";

export function RecordsScreen() {
  const location = useLocation();
  const isFollowUps = location.pathname.startsWith("/auto-director/follow-ups");

  return (
    <div className="mobile-screen-in">
      {isFollowUps ? <NotificationsView /> : <RecordsView />}
    </div>
  );
}
