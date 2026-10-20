import {
  BellRing,
  Briefcase,
  Coins,
  FileBarChart,
  HeartHandshake,
  History,
  LayoutDashboard,
  MessageSquare,
  MessagesSquare,
  PhoneCall,
  ScrollText,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /**
   * Si `true`, el ítem solo se muestra para `admin` (se oculta a `manager`).
   * El backend ya bloquea el acceso con 403; esto es el gating de UI.
   */
  adminOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/resumen", label: "Resumen", icon: LayoutDashboard },
  { href: "/reportes", label: "Reportes", icon: FileBarChart },
  { href: "/usuarios", label: "Usuarios", icon: Users },
  { href: "/llamadas", label: "Llamadas", icon: PhoneCall },
  { href: "/mensajes", label: "Mensajes", icon: MessageSquare },
  { href: "/feedback", label: "Feedback", icon: MessagesSquare },
  { href: "/alertas", label: "Alertas", icon: BellRing },
  { href: "/creditos", label: "Créditos", icon: Coins },
  { href: "/logs", label: "Logs", icon: ScrollText },
  { href: "/cuidadores", label: "Cuidadores", icon: HeartHandshake },
  { href: "/contratantes", label: "Contratantes", icon: Briefcase },
  { href: "/auditoria", label: "Auditoría", icon: History },
  { href: "/seguridad", label: "Seguridad", icon: ShieldCheck, adminOnly: true },
];
