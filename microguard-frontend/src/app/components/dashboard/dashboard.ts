import { Component, OnInit, Inject, PLATFORM_ID, ChangeDetectorRef } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { UploadedFile, validateUpload, ALLOWED_EXTENSIONS, MAX_FILES } from '../../services/upload-validation';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './dashboard.html'
})
export class DashboardComponent implements OnInit {

  name = '';
  services: string[] = [];
  database = '';
  communication = '';
  history: any[] = [];
  historyLoaded = false;

  // ── 2.0: analysis mode + optional technical context (Advanced only) ──
  analysisMode: 'BASIC' | 'ADVANCED' = 'BASIC';
  backendFramework = '';
  language = '';
  frameworkVersion = '';
  authMechanism = '';
  files: UploadedFile[] = [];
  uploadErrors: string[] = [];
  formError = '';
  submitting = false;
  readonly frameworks = ['Spring Boot', 'Node.js / Express', 'Django', 'FastAPI', 'Other'];
  readonly languages = ['Java', 'Python', 'JavaScript / TypeScript', 'Other'];
  readonly authOptions = ['JWT', 'OAuth2', 'Keycloak', 'Basic', 'None'];
  readonly allowedExtensions = ALLOWED_EXTENSIONS.map(e => '.' + e).join(',');
  readonly maxFiles = MAX_FILES;

  constructor(
    private api: ApiService,
    private auth: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit() {
    if (!isPlatformBrowser(this.platformId)) return;

    this.historyLoaded = false;
    this.history = [];

    this.auth.init().then(authenticated => {

      // ✅ authenticated = true on first Google login redirect
      // ✅ isLoggedIn() = true on back navigation (from sessionStorage)
      const loggedIn = authenticated || this.auth.isLoggedIn();

      if (!loggedIn) {
        this.router.navigate(['/login']);
        return;
      }

      this.api.registerMe().catch(() => {});
      this.loadHistory();

    }).catch(() => {
      if (!this.auth.isLoggedIn()) {
        this.router.navigate(['/login']);
      } else {
        this.api.registerMe().catch(() => {});
        this.loadHistory();
      }
    });
  }

  loadHistory() {
    this.api.getProjects().then(res => {
      this.history = res.data || [];
      this.historyLoaded = true;
      this.cdr.detectChanges();
    }).catch(() => {
      this.historyLoaded = true;
      this.cdr.detectChanges();
    });
  }

  logout() {
    this.auth.logout();
  }

  setMode(mode: 'BASIC' | 'ADVANCED') {
    this.analysisMode = mode;
    this.formError = '';
  }

  /** Reads the chosen files as text only; invalid files are rejected with a message. */
  async onFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const selected = Array.from(input.files || []);
    this.uploadErrors = [];
    for (const f of selected) {
      const content = await f.text();
      const err = validateUpload(f.name, content, f.size, this.files);
      if (err) { this.uploadErrors.push(err); continue; }
      this.files.push({ name: f.name.split(/[\\/]/).pop() || f.name, content, size: f.size });
    }
    input.value = '';
    this.cdr.detectChanges();
  }

  removeFile(name: string) {
    this.files = this.files.filter(f => f.name !== name);
  }

  addProject() {
    if (!isPlatformBrowser(this.platformId) || this.submitting) return;

    const trimmed = this.name.trim();
    if (!trimmed) { this.formError = 'Project name is required.'; return; }
    if (trimmed.length > 100) { this.formError = 'Project name must be at most 100 characters.'; return; }
    this.formError = '';

    // Original three inputs (+ legacy `services`) — unchanged shape for Basic mode.
    const data: any = {
      name: this.name,
      services: this.services,
      database: this.database,
      communication: this.communication,
      analysisMode: this.analysisMode
    };
    // JSON stored in PostgreSQL (limited column) never contains file contents.
    const summary: any = { ...data };

    if (this.analysisMode === 'ADVANCED') {
      data.techStack = {
        backendFramework: this.backendFramework || null,
        language: this.language || null,
        frameworkVersion: this.frameworkVersion.trim() || null,
        authMechanism: this.authMechanism || null
      };
      summary.techStack = data.techStack;
      if (this.files.length) {
        data.files = this.files.map(f => ({ name: f.name, content: f.content }));
        summary.fileNames = this.files.map(f => f.name);
      }
    }

    this.submitting = true;
    this.api.createArchitecture(data).then(res => {
      const projectId = res?.data?.projectId;
      if (!projectId) { console.error('❌ PROJECT ID is null'); this.submitting = false; return; }

      this.api.createProject({
        projectId: projectId,
        projectName: this.name,
        architectureJson: JSON.stringify(summary)
      }).catch(err => console.error('Save project error:', err));

      this.router.navigate(['/analysis', projectId]);
    }).catch(err => {
      console.error('API ERROR:', err);
      this.formError = err?.response?.data?.message || 'Submission failed. Please check your inputs and try again.';
      this.submitting = false;
      this.cdr.detectChanges();
    });
  }

  viewHistory(projectId: string) {
    this.router.navigate(['/analysis', projectId]);
  }
}