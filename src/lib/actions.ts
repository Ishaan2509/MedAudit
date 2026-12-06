"use client";
// Every state-changing workflow function, as one async facade.
//   demo mode (NEXT_PUBLIC_DATA_ADAPTER=mock): runs the engine in the browser exactly as before;
//   api mode: sends the call to the server, which runs the same engine and enforces who may do what.
import { localActions, ACTION_NAMES, type ActionName, type LocalActions } from "./actions-local.ts";
import { API_MODE, runRemoteAction } from "./remote.ts";

type Async<F> = F extends (...args: infer A) => infer R ? (...args: A) => Promise<Awaited<R>> : never;
export type Actions = { [K in ActionName]: Async<LocalActions[K]> };

export const act = Object.fromEntries(ACTION_NAMES.map((name) => [name, (...args: unknown[]) =>
  API_MODE ? runRemoteAction(name, args) : Promise.resolve((localActions[name] as (...a: unknown[]) => unknown)(...args)),
])) as unknown as Actions;
