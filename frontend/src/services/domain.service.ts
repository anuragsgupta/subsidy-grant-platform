import { apiClient } from './api-client';
import type { PagedResponse } from '../types/api.types';
import type * as T from '../types/backend';

export const schemeService = {
  list: (page=0,size=20) => apiClient.get<PagedResponse<T.SchemeSummary>>(`/schemes?page=${page}&size=${size}`).then(r=>r.data),
  get: (id:string) => apiClient.get<T.Scheme>(`/schemes/${id}`).then(r=>r.data),
  create: (body:T.CreateSchemeRequest) => apiClient.post<T.Scheme>('/schemes',body).then(r=>r.data),
  update: (id:string,body:T.UpdateSchemeRequest) => apiClient.put<T.Scheme>(`/schemes/${id}`,body).then(r=>r.data),
  setStatus: (id:string,status:T.SchemeStatus) => apiClient.patch<T.Scheme>(`/schemes/${id}/status`,{status}).then(r=>r.data),
};

export const userService = {
  list: (params:URLSearchParams) => apiClient.get<PagedResponse<T.UserSummary>>(`/users?${params}`).then(r=>r.data),
  get: (id:string) => apiClient.get<T.UserDetail>(`/users/${id}`).then(r=>r.data),
  create: (body:T.CreateUserRequest) => apiClient.post<T.UserDetail>('/users',body).then(r=>r.data),
  update: (id:string,body:T.UpdateUserRequest) => apiClient.put<T.UserDetail>(`/users/${id}`,body).then(r=>r.data),
  setStatus: (id:string,active:boolean) => apiClient.patch(`/users/${id}/status`,{active}),
  changeRole: (id:string,roleId:number) => apiClient.put<T.UserDetail>(`/users/${id}/role`,{roleId}).then(r=>r.data),
  changeRegions: (id:string,regionIds:number[]) => apiClient.put<T.UserDetail>(`/users/${id}/regions`,{regionIds}).then(r=>r.data),
};

export const roleService = { list: () => apiClient.get<T.Role[]>('/roles').then(r=>r.data) };
export const regionService = {
  list: (type?:T.RegionType,parentId?:number) => { const p=new URLSearchParams(); if(type)p.set('type',type); if(parentId)p.set('parentId',String(parentId)); return apiClient.get<T.Region[]>(`/regions?${p}`).then(r=>r.data) },
  get: (id:number) => apiClient.get<T.Region>(`/regions/${id}`).then(r=>r.data),
  create: (body:{code:string;name:string;type:T.RegionType;parentId?:number}) => apiClient.post<T.Region>('/regions',body).then(r=>r.data),
  update: (id:number,name:string) => apiClient.put<T.Region>(`/regions/${id}`,{name}).then(r=>r.data),
};
export const auditService = {
  list: (params:URLSearchParams) => apiClient.get<PagedResponse<T.AuditLog>>(`/audit?${params}`).then(r=>r.data),
};
export const applicationService = {
  list: (page=0,size=20) => apiClient.get<PagedResponse<T.ApplicationSummary>>(`/applications?page=${page}&size=${size}`).then(r=>r.data),
  get: (id:string) => apiClient.get<T.Application>(`/applications/${id}`).then(r=>r.data),
};
export const beneficiaryService = {
  list: (page=0,size=20) => apiClient.get<PagedResponse<T.BeneficiarySummary>>(`/beneficiaries?page=${page}&size=${size}`).then(r=>r.data),
  get: (id:string) => apiClient.get<T.BeneficiarySummary>(`/beneficiaries/${id}`).then(r=>r.data),
};
export const settingService = {
  list: () => apiClient.get<T.Setting[]>('/settings').then(r=>r.data),
  update: (key:string,value:string) => apiClient.put<T.Setting>(`/settings/${key}`,{value}).then(r=>r.data),
};
