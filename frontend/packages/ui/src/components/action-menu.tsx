'use client';

import { Menu } from '@base-ui/react/menu';
import { MoreHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { circleIconButtonClass, type CircleIconButtonVariant } from './circle-icon-button';

export interface ActionMenuItem {
  key: string;
  label: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

export interface ActionMenuProps {
  items: ActionMenuItem[];
  label?: string;
  icon?: ReactNode;
  variant?: CircleIconButtonVariant;
  size?: 'lg' | 'md' | 'sm';
  align?: 'start' | 'center' | 'end';
}

export function ActionMenu({ items, label = 'More actions', icon, variant = 'muted', size = 'lg', align = 'end' }: ActionMenuProps) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={label} title={label} className={circleIconButtonClass(variant, size)}>
        {icon ?? <MoreHorizontal />}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align={align} className="z-50 outline-none">
          <Menu.Popup className="glass-strong depth-3 min-w-52 origin-[var(--transform-origin)] rounded-[22px] !bg-[var(--glass-fill-solid)] p-1.5 outline-none transition-[opacity,scale] duration-[var(--dur-enter-sm)] [transition-timing-function:var(--ease-spring)] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            {items.map((item) => (
              <Menu.Item
                key={item.key}
                disabled={item.disabled}
                onClick={() => item.onSelect()}
                className={cn(
                  'flex cursor-pointer select-none items-center gap-3 rounded-pill px-3.5 py-2.5 text-label outline-none transition-colors duration-150 data-[highlighted]:bg-[var(--glass-fill-strong)] data-[highlighted]:shadow-[inset_1px_1px_0_rgba(255,255,255,0.7)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 [&_svg]:size-4',
                  item.destructive ? 'text-danger' : 'text-on-surface',
                )}
              >
                {item.icon}
                {item.label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
