import type { RefObject } from 'react';
import { Menu, MenuItem, Popover, Separator, SubmenuTrigger, Text } from 'react-aria-components';
import css from './board.module.css';

export type DriverChoice = { id: string; name: string; note: string; possible: boolean };

type Props = {
  anchor: RefObject<HTMLElement | null>;
  choices: DriverChoice[];
  /** Commands that make no sense for this selection. */
  disabled: string[];
  onCommand: (command: string) => void;
  onAssign: (driver: string) => void;
  onClose: () => void;
};

export function OrderMenu({ anchor, choices, disabled, onCommand, onAssign, onClose }: Props) {
  return (
    <Popover
      isOpen
      onOpenChange={(open) => !open && onClose()}
      triggerRef={anchor}
      placement="bottom start"
      className={css.menu ?? ''}
    >
      <Menu
        aria-label="Order commands"
        autoFocus="first"
        disabledKeys={disabled}
        onAction={(key) => onCommand(String(key))}
        onClose={onClose}
      >
        <MenuItem id="open">Open order</MenuItem>
        <SubmenuTrigger>
          <MenuItem id="assign">
            Assign to
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" className={css.mark}>
              <path d="M6 3l5 5-5 5" />
            </svg>
          </MenuItem>
          <Popover className={css.menu ?? ''}>
            <Menu
              aria-label="Drivers"
              disabledKeys={choices.filter((c) => !c.possible).map((c) => c.id)}
              onAction={(key) => onAssign(String(key))}
            >
              {choices.map((c) => (
                <MenuItem key={c.id} id={c.id} textValue={c.name}>
                  <Text slot="label">{c.name}</Text>
                  <Text slot="description">{c.note}</Text>
                </MenuItem>
              ))}
            </Menu>
          </Popover>
        </SubmenuTrigger>
        <Separator />
        <MenuItem id="earlier">15 minutes earlier</MenuItem>
        <MenuItem id="later">15 minutes later</MenuItem>
        <Separator />
        <MenuItem id="waiting">Move to waiting</MenuItem>
        <MenuItem id="release">Release hold</MenuItem>
      </Menu>
    </Popover>
  );
}
