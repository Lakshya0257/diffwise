import type { ReactNode } from "react";
import type { Theme } from "@/hooks/useTheme";
import { type Route, routeHref } from "@/hooks/useRoute";
import { BrandMark, Icon, type IconName } from "./ui/Icon";

interface Props {
  route: Route;
  host: string;
  theme: Theme;
  monitorCount: number;
  changeCount: number;
  onToggleTheme: () => void;
  onDisconnect: () => void;
  children: ReactNode;
}

const NAV: Array<{ page: Route["page"]; label: string; icon: IconName }> = [
  { page: "overview", label: "Overview", icon: "overview" },
  { page: "monitors", label: "Monitors", icon: "monitors" },
  { page: "changes", label: "Changes", icon: "changes" },
];

export const Shell = ({ route, host, theme, monitorCount, changeCount, onToggleTheme, onDisconnect, children }: Props) => (
  <div className="shell">
    <aside className="sidebar">
      <div className="sidebar-brand">
        <BrandMark />
        <span>Tripwire</span>
      </div>
      <nav className="sidebar-nav" aria-label="Primary">
        {NAV.map((item) => {
          const count = item.page === "monitors" ? monitorCount : item.page === "changes" ? changeCount : null;
          const href = routeHref(item.page === "monitors" ? { page: "monitors", monitorId: null } : { page: item.page } as Route);
          return (
            <a key={item.page} href={href} className={`nav-item ${route.page === item.page ? "active" : ""}`} aria-current={route.page === item.page ? "page" : undefined}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {count !== null && count > 0 && <span className="nav-count">{count}</span>}
            </a>
          );
        })}
      </nav>
      <div className="sidebar-foot">
        <div className="sidebar-endpoint" title={host}>
          <span className="endpoint-dot" aria-hidden="true" />
          <span>{host}</span>
        </div>
        <div className="sidebar-actions">
          <button className="icon-button" onClick={onToggleTheme} aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"} title="Toggle theme">
            <Icon name={theme === "dark" ? "sun" : "moon"} />
          </button>
          <button className="icon-button" onClick={onDisconnect} aria-label="Disconnect" title="Disconnect">
            <Icon name="logout" />
          </button>
        </div>
      </div>
    </aside>
    <main className="content">{children}</main>
  </div>
);

interface HeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

export const PageHeader = ({ title, description, actions }: HeaderProps) => (
  <header className="page-header">
    <div>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {actions && <div className="page-actions">{actions}</div>}
  </header>
);
