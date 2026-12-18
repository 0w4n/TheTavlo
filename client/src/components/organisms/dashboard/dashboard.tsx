import type { WidgetsState } from '#features/widgets/presentation/context/widgetReducer';
import { useMemo, useState } from 'react';
import {
  DEFAULT_BREAKPOINTS,
  DEFAULT_COLS,
  Responsive,
  useContainerWidth,
  type LayoutItem,
} from 'react-grid-layout';
import { fastHorizontalCompactor } from 'react-grid-layout/extras';

import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import WidgetErrorBoundary from '#features/widgets/components/templates/base/errorBoundary/WidgetErrorBoundary';
import WidgetContainer from '#features/widgets/components/templates/base/container/WidgetContainer';

type Props = {
  widgetState: WidgetsState;
};

export function Dashboard({ widgetState }: Props) {
  const widgets = widgetState.widgets;
  const editMode = widgetState.editMode;
  const { width, containerRef, mounted } = useContainerWidth();
  const [breakpoint, setBreakpoint] = useState<string>('lg');

  const layouts = useMemo<Record<string, LayoutItem[]>>(() => {
    const items = widgets.map((value) => ({
      i: value.id,
      ...(value.layout?.[breakpoint] ?? { x: 0, y: 0, w: 2, h: 2 }),
    }));
    return { [breakpoint]: items };
  }, [widgets, breakpoint]);

  const children = useMemo(
    () =>
      widgets.map((item) => (
        <div key={item.id}>
          <WidgetErrorBoundary>
            <WidgetContainer type={item.type} widget={item} editMode={editMode} />
          </WidgetErrorBoundary>
        </div>
      )),
    [widgets, editMode],
  );

  return (
    <div ref={containerRef}>
      {mounted && (
        <Responsive
          className="layout"
          layouts={layouts}
          breakpoints={DEFAULT_BREAKPOINTS}
          cols={DEFAULT_COLS}
          width={width}
          rowHeight={135}
          maxRows={5}
          dragConfig={{ enabled: editMode }}
          resizeConfig={{ enabled: editMode, handles: ['se'] }}
          onBreakpointChange={(newBreakpoint) => {
            setBreakpoint(newBreakpoint);
          }}
          compactor={fastHorizontalCompactor}
        >
          {children}
        </Responsive>
      )}
    </div>
  );
}