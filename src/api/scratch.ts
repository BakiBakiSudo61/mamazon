import { api } from './client';
import type {
  ScratchAccount,
  ScratchAction,
} from '../../shared/scratch/actions';
export const scratchApi = {
  get: () => api.get<ScratchAccount>('/scratch'),
  act: (revision: number, action: ScratchAction) =>
    api.post<ScratchAccount>('/scratch', { revision, action }),
};
