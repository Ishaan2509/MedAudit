import * as store from "../../store";
import * as workflows from "../../mock";

export * from "../../store";
export {
  createAuditCase,
  intakeDecision,
  simulateDemoExtraction,
  saveDraftLetter,
  addManualFinding,
  escalateFinding,
  setFindingResponse,
  selectPatientAction,
  approveDraftLetter,
  referenceRules,
} from "../../mock";
export { compareBillVersions, reconcileInsurance, auditBillTotal, AUDIT_TOLERANCE_RUPEES } from "../../audit";

export const mockRepository = {
  mode: "mock" as const,
  store,
  workflows,
  getSnapshot: store.getSnapshot,
  getServerSnapshot: store.getServerSnapshot,
  subscribe: store.subscribe,
  initialize: store.hydrateStore,
  reset: store.resetMockState,
};

export type MockRepository = typeof mockRepository;
