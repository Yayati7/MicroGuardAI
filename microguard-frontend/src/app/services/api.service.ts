import { Injectable } from '@angular/core';
import axios from 'axios';
import { AuthService } from './auth.service';
import { appOrigin } from './app-origin';

@Injectable({
  providedIn: 'root'
})
export class ApiService {

  // same-origin: nginx proxies /api to the gateway
  private get baseUrl() { return appOrigin(); }

  constructor(private auth: AuthService) {}

  private async getHeaders() {
    const token = await this.auth.getValidToken();
    return { Authorization: 'Bearer ' + token };
  }

  async registerMe() {
    const headers = await this.getHeaders();
    return axios.post(`${this.baseUrl}/api/users/me`, {}, { headers });
  }

  async createArchitecture(data: any) {
    const headers = await this.getHeaders();
    return axios.post(`${this.baseUrl}/api/architecture`, data, { headers });
  }

  async createProject(data: { projectId: string, projectName: string, architectureJson: string }) {
    const headers = await this.getHeaders();
    return axios.post(`${this.baseUrl}/api/projects`, data, { headers });
  }

  async getProjects() {
    const headers = await this.getHeaders();
    return axios.get(`${this.baseUrl}/api/projects`, { headers });
  }

  async getAnalysis(projectId: string) {
    const headers = await this.getHeaders();
    return axios.get(`${this.baseUrl}/api/analysis/${projectId}`, { headers });
  }

  // ── 2.0 ──────────────────────────────────────────────
  /** Existing backend endpoint (own history only); used for the dashboard and project list. */
  async getUserAnalyses(userId: string) {
    const headers = await this.getHeaders();
    return axios.get(`${this.baseUrl}/api/analysis/user/${userId}`, { headers });
  }

  async generateFix(projectId: string, riskId: string) {
    const headers = await this.getHeaders();
    return axios.post(`${this.baseUrl}/api/analysis/${projectId}/remediation`, { riskId }, { headers, timeout: 300000 });
  }

  async getFixHistory(projectId: string) {
    const headers = await this.getHeaders();
    return axios.get(`${this.baseUrl}/api/analysis/${projectId}/remediation`, { headers });
  }
}
