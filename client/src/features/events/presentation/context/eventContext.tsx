import { useCallback, useEffect, useMemo, useReducer } from "react";
import { eventsReducer, initialEventsState } from "./eventReducer";
import type { AppErr } from "#core/appCore/domain/AppCore.type";
import {
  EventsContext,
  type EventsContextValue,
  type EventsProviderProp,
} from "./eventContext.type";
import type { AnyEvent } from "#features/events/domain/events.entity";

export function EventsProvider({
  children,
  eventsService,
}: EventsProviderProp) {
  const [state, dispatch] = useReducer(eventsReducer, initialEventsState);

  // Freshness semantics (current): one-shot fetch when the service identity changes
  // (i.e. panel scope changes). No realtime subscription exists in EventsService/Repository.
  const fetchEvents = useCallback(async () => {
    dispatch({ type: "FETCH_EVENTS_START" });

    try {
      const events = await eventsService.getAllEvents();
      dispatch({ type: "FETCH_EVENTS_SUCCESS", payload: events });
    } catch (error) {
      dispatch({ type: "FETCH_EVENTS_ERROR", payload: error as AppErr });
    }
  }, [eventsService]);

  // Local-state only: repository/service persistence is not wired in this context.
  const createEvent = useCallback(async (eventData: AnyEvent) => {
    dispatch({ type: "CREATE_EVENTS_SUCCESS", payload: eventData });
  }, []);

  useEffect(() => {
    void fetchEvents();
  }, [fetchEvents]);

  const value = useMemo<EventsContextValue>(
    () => ({
      state,
      fetchEvents,
      createEvent,
    }),
    [state, fetchEvents, createEvent],
  );

  return <EventsContext.Provider value={value}>{children}</EventsContext.Provider>;
}
