import { repository } from "../repositories";

export function resetMockState() {
  repository.reset();
}
