import { createContext, useContext, type ReactNode, type CSSProperties } from 'react';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';

const HandleContext = createContext<ReturnType<typeof useSortable> | null>(null);
export function SortableStack({
  ids,
  change,
  children,
}: {
  ids: string[];
  change: (ids: string[]) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id)
          change(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}
export function SortableItem({ id, children }: { id: string; children: ReactNode }) {
  const sortable = useSortable({ id });
  return (
    <HandleContext.Provider value={sortable}>
      <div
        ref={sortable.setNodeRef}
        className={`sortable-item ${sortable.isDragging ? 'is-dragging' : ''}`}
        style={
          {
            transform: CSS.Transform.toString(sortable.transform),
            transition: sortable.transition,
            position: 'relative',
            zIndex: sortable.isDragging ? 5 : undefined,
          } as CSSProperties
        }
      >
        {children}
      </div>
    </HandleContext.Provider>
  );
}
export function SortHandle({ label, disabled = false }: { label: string; disabled?: boolean }) {
  const value = useContext(HandleContext)!;
  return (
    <button
      type="button"
      className="sort-handle"
      ref={value.setActivatorNodeRef}
      {...value.attributes}
      {...value.listeners}
      aria-label={label}
      title={label}
      disabled={disabled}
    >
      <GripVertical size={18} />
    </button>
  );
}
