import { Outlet, useLocation } from "react-router-dom";
import BottomNav from "./BottomNav";
import TopBar from "./TopBar";
import { ThemeBackdropLayer } from "@/components/chrome/ThemeBackdropLayer";
import { ModuleSecurityGate } from "@/components/security/SecurityGate";
import { HomeLayoutGate } from "@/components/home/HomeLayoutGate";
import { FcmBootstrap } from "@/components/notifications/FcmBootstrap";
import { AlarmRingingOverlay } from "@/components/display/AlarmRingingOverlay";
import { useAuth } from "@/auth/AuthContext";
import { useAppearance } from "@/hooks/useAppearance";

const AppLayout = () => {
  const location = useLocation();
  const { dataUid } = useAuth();
  const { theme } = useAppearance();
  const uiStyle = theme.uiStyle ?? "classic";
  const floatingDock = uiStyle === "obsidian" || uiStyle === "aurora_play";
  const isLogin = location.pathname === "/login";
  const hideChrome =
    location.pathname === "/notes/quick" ||
    location.pathname === "/calendar-app" ||
    location.pathname.startsWith("/widget");

  if (isLogin) return <Outlet />;

  if (hideChrome) {
    return (
      <div className="min-h-[100dvh] bg-background safe-top">
        <FcmBootstrap />
        <AlarmRingingOverlay uid={dataUid} />
        <ModuleSecurityGate><Outlet /></ModuleSecurityGate>
      </div>
    );
  }

  return (
    <HomeLayoutGate>
      <div className="relative flex min-h-[100dvh] min-h-[100svh] flex-col bg-background">
        <ThemeBackdropLayer />
        <FcmBootstrap />
        <AlarmRingingOverlay uid={dataUid} />
        <TopBar />
        <main
          className={`relative z-10 w-full min-w-0 flex-1 overflow-x-hidden overflow-y-auto ${
            floatingDock
              ? "pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))]"
              : "pb-[calc(4rem+env(safe-area-inset-bottom,0px))]"
          }`}
        >
          <div className="mx-auto w-full min-w-0 max-w-screen-sm sm:max-w-screen-md md:max-w-screen-lg xl:max-w-screen-xl">
            <ModuleSecurityGate><Outlet /></ModuleSecurityGate>
          </div>
        </main>
      </div>
      <BottomNav />
    </HomeLayoutGate>
  );
};

export default AppLayout;
