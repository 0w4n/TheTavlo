import { Modal } from "#components/molecules/modal";
import type { Widget, WidgetType } from "#features/widgets/domain/widget.entity";
import AddWidget from "./addWidget";

export interface WidgetsModalProps {
  onClose: () => void;
  onAddWidget: (type: WidgetType) => Promise<Widget>;
}

/** Modal de **Widgets** (botón secundario de HomePage y PanelRoute). */
export default function WidgetsModal({ onClose, onAddWidget }: WidgetsModalProps) {
  return (
    <Modal size="full" onClose={onClose}>
      <AddWidget onClose={onClose} onAddWidget={onAddWidget} />
    </Modal>
  );
}
