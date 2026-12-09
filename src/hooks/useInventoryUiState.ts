import { useState } from 'react';
import { type InventoryStack } from '../engine/gameRules';
import { InventoryFilter } from '../components/profile/profileTypes';

export function useInventoryUiState() {
  const [busyKeys, setBusyKeys] = useState<Set<string>>(() => new Set());
  const [invFilter, setInvFilter] = useState<InventoryFilter>('all');
  const [slotFilter, setSlotFilter] = useState<string | null>(null);
  const [pickerSlot, setPickerSlot] = useState<string | null>(null);
  const [adventureBoxOpen, setAdventureBoxOpen] = useState(false);
  const [boxDragItem, setBoxDragItem] = useState<{
    source: 'bag' | 'chest';
    item: InventoryStack;
  } | null>(null);
  const [bagBoxDropActive, setBagBoxDropActive] = useState(false);
  const [chestBoxDropActive, setChestBoxDropActive] = useState(false);
  const [boxBusyKey, setBoxBusyKey] = useState<string | null>(null);
  const [draggingBagItem, setDraggingBagItem] = useState<InventoryStack | null>(null);
  const [hoveredBagItem, setHoveredBagItem] = useState<InventoryStack | null>(null);
  const [draggingEquippedSlot, setDraggingEquippedSlot] = useState<string | null>(null);
  const [hoveredDropSlot, setHoveredDropSlot] = useState<string | null>(null);
  const [hoveredBagDrop, setHoveredBagDrop] = useState(false);
  return { busyKeys, setBusyKeys, invFilter, setInvFilter, slotFilter, setSlotFilter, pickerSlot, setPickerSlot, adventureBoxOpen, setAdventureBoxOpen, boxDragItem, setBoxDragItem, bagBoxDropActive, setBagBoxDropActive, chestBoxDropActive, setChestBoxDropActive, boxBusyKey, setBoxBusyKey, draggingBagItem, setDraggingBagItem, hoveredBagItem, setHoveredBagItem, draggingEquippedSlot, setDraggingEquippedSlot, hoveredDropSlot, setHoveredDropSlot, hoveredBagDrop, setHoveredBagDrop };
}
