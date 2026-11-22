import { apiClient } from '../../../services/api-client';
import type { PagedResponse } from '../../../types/api.types';
import type { Application, ApplicationStatus, ApplicationStatusHistory, ApplicationSummary, CreateApplicationRequest } from '../types/application.types';

async function list(page = 0, size = 100): Promise<PagedResponse<ApplicationSummary>> {
  const { data } = await apiClient.get<PagedResponse<ApplicationSummary>>('/applications', { params: { page, size } });
  return data;
}
async function get(id: string): Promise<Application> {
  const { data } = await apiClient.get<Application>(`/applications/${id}`);
  return data;
}
async function create(request: CreateApplicationRequest): Promise<Application> {
  const { data } = await apiClient.post<Application>('/applications', request);
  return data;
}
async function setStatus(id: string, status: ApplicationStatus): Promise<Application> {
  const { data } = await apiClient.patch<Application>(`/applications/${id}/status`, { status });
  return data;
}
async function submit(id: string): Promise<Application> {
  const { data } = await apiClient.post<Application>(`/applications/${id}/submit`);
  return data;
}
async function decide(id: string, action: 'APPROVE' | 'REJECT' | 'CLARIFICATION', comment: string): Promise<Application> {
  const { data } = await apiClient.post<Application>(`/applications/${id}/decision`, { action, comment });
  return data;
}
async function history(id: string): Promise<ApplicationStatusHistory[]> {
  const { data } = await apiClient.get<ApplicationStatusHistory[]>(`/applications/${id}/history`);
  return data;
}
async function escalate(id: string, comment: string): Promise<unknown> {
  const { data } = await apiClient.post<unknown>(`/applications/${id}/escalate`, null, { params: { comment } });
  return data;
}
export const applicationService = { list, get, create, setStatus, submit, decide, history, escalate };