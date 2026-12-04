declare module 'lucide-react' {
  import { FC, SVGProps } from 'react'
  
  interface LucideProps extends SVGProps<SVGSVGElement> {
    size?: number | string
    color?: string
    strokeWidth?: number | string
    absoluteStrokeWidth?: boolean
    className?: string
  }

  type LucideIcon = FC<LucideProps>

  // Re-export all icons as LucideIcon type
  export const Radio: LucideIcon
  export const Users: LucideIcon
  export const Shield: LucideIcon
  export const Eye: LucideIcon
  export const Clock: LucideIcon
  export const AlertTriangle: LucideIcon
  export const Sun: LucideIcon
  export const Moon: LucideIcon
  export const X: LucideIcon
  export const MapPin: LucideIcon
  export const Star: LucideIcon
  export const Lock: LucideIcon
  export const Unlock: LucideIcon
  export const KeyRound: LucideIcon
  export const ChevronRight: LucideIcon
  export const History: LucideIcon
  export const LogOut: LucideIcon
  export const Loader2: LucideIcon
  export const ArrowLeft: LucideIcon
  export const Search: LucideIcon
  export const Hash: LucideIcon
  export const CheckCircle2: LucideIcon
  export const Swords: LucideIcon
  export const Zap: LucideIcon
  export const LayoutDashboard: LucideIcon
  export const UserCog: LucideIcon
  export const BookOpen: LucideIcon
  export const Route: LucideIcon
  export const Gamepad2: LucideIcon
  export const Trophy: LucideIcon
  export const FileText: LucideIcon
  export const Settings: LucideIcon
  export const Play: LucideIcon
  export const Pause: LucideIcon
  export const Square: LucideIcon
  export const RotateCcw: LucideIcon
  export const Plus: LucideIcon
  export const Edit2: LucideIcon
  export const Trash2: LucideIcon
  export const TrendingUp: LucideIcon
  export const Volume2: LucideIcon
  export const VolumeX: LucideIcon
  export const Send: LucideIcon
  export const XCircle: LucideIcon
  export const Compass: LucideIcon
  export const RefreshCw: LucideIcon
  export const Save: LucideIcon
  export const ChevronDown: LucideIcon
  export const ChevronUp: LucideIcon
  export const GripVertical: LucideIcon
  export const Crosshair: LucideIcon
  export const Target: LucideIcon
  export const Info: LucideIcon
  export const Award: LucideIcon
  export const Timer: LucideIcon
  export const Activity: LucideIcon
  export const Wifi: LucideIcon
  export const WifiOff: LucideIcon
  export const Power: LucideIcon
}
