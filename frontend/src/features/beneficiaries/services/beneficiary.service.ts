import { apiClient } from '../../../services/api-client';
import type { PagedResponse } from '../../../types/api.types';
import type { Beneficiary, BeneficiaryRequest, BeneficiarySummary } from '../types/beneficiary.types';
import {
  getAllBeneficiaries,
  getBeneficiaryById,
  getBeneficiaryByUserId,
} from '../../../services/demo-data.service';
import type { DemoBeneficiary } from '../../../services/demo-data.service';

async function list(page = 0, size = 100): Promise<PagedResponse<BeneficiarySummary>> {
  const { data } = await apiClient.get<PagedResponse<BeneficiarySummary>>('/beneficiaries', { params: { page, size } });
  return data;
}

async function get(id: string): Promise<Beneficiary> {
  const { data } = await apiClient.get<Beneficiary>(`/beneficiaries/${id}`);
  return data;
}

async function create(request: BeneficiaryRequest): Promise<Beneficiary> {
  const { data } = await apiClient.post<Beneficiary>('/beneficiaries', request);
  return data;
}

async function update(id: string, request: BeneficiaryRequest): Promise<Beneficiary> {
  const { data } = await apiClient.put<Beneficiary>(`/beneficiaries/${id}`, request);
  return data;
}

async function getAll(): Promise<DemoBeneficiary[]> {
  return getAllBeneficiaries();
}

async function getById(id: string): Promise<DemoBeneficiary | undefined> {
  return getBeneficiaryById(id);
}

async function getByUserId(userId: string): Promise<DemoBeneficiary | undefined> {
  return getBeneficiaryByUserId(userId);
}

export const beneficiaryService = { list, get, create, update, getAll, getById, getByUserId };