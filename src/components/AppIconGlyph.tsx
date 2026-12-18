import React from 'react';
import {
  Activity,
  BookOpen,
  Calculator,
  Calendar,
  Camera,
  CheckSquare,
  Clock,
  CloudSun,
  Compass,
  Cpu,
  CreditCard,
  FileText,
  Folder,
  HardDrive,
  Hash,
  Headphones,
  Image,
  Languages,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Mic,
  Music,
  Navigation,
  Newspaper,
  Phone,
  Play,
  Settings,
  ShieldCheck,
  ShoppingBag,
  StickyNote,
  Terminal,
  Users,
} from 'lucide-react';

interface AppIconGlyphProps {
  iconKey: string;
  accentColor: string;
  surfaceColor: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const ICON_MAP: Record<string, React.ComponentType<{className?: string; strokeWidth?: number}>> = {
  phone: Phone,
  message: MessageSquare,
  compass: Compass,
  camera: Camera,
  music: Music,
  mail: Mail,
  messageCircle: MessageCircle,
  mapPin: MapPin,
  calendar: Calendar,
  image: Image,
  clock: Clock,
  stickyNote: StickyNote,
  hardDrive: HardDrive,
  play: Play,
  headphones: Headphones,
  calculator: Calculator,
  folder: Folder,
  creditCard: CreditCard,
  cloudSun: CloudSun,
  users: Users,
  hash: Hash,
  fileText: FileText,
  checkSquare: CheckSquare,
  activity: Activity,
  mic: Mic,
  languages: Languages,
  bookOpen: BookOpen,
  shoppingBag: ShoppingBag,
  settings: Settings,
  cpu: Cpu,
  newspaper: Newspaper,
  shieldCheck: ShieldCheck,
  terminal: Terminal,
  navigation: Navigation,
};

export const AppIconGlyph: React.FC<AppIconGlyphProps> = ({
  iconKey,
  accentColor,
  surfaceColor,
  size = 'md',
}) => {
  const Icon = ICON_MAP[iconKey] ?? Compass;

  const boxSize =
    size === 'xs'
      ? 'w-[17px] h-[17px] rounded-[5px]'
      : size === 'sm'
        ? 'w-9 h-9 rounded-[11px]'
        : size === 'lg'
          ? 'w-14 h-14 rounded-[18px]'
          : 'w-11 h-11 rounded-[14px]';

  const iconSize =
    size === 'xs'
      ? 'w-2.5 h-2.5'
      : size === 'sm'
        ? 'w-4 h-4'
        : size === 'lg'
          ? 'w-7 h-7'
          : 'w-5 h-5';

  return (
    <div
      className={`${boxSize} flex items-center justify-center shadow-sm shrink-0 select-none`}
      style={{backgroundColor: surfaceColor, color: accentColor}}
    >
      <Icon className={iconSize} strokeWidth={2} />
    </div>
  );
};
