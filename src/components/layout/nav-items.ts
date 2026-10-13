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
  { href: "/seguridad", label: "Seguridad", icon: ShieldCheck },
];
