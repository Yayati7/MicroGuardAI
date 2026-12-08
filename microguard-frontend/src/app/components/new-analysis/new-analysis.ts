import { Component, PLATFORM_ID, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ensureSession } from '../../core/session';
import { UploadedFile, validateUpload, ALLOWED_EXTENSIONS, MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_BYTES } from '../../services/upload-validation';
import { Topology } from '../../ui/topology';
import { TagInput } from '../../ui/tag-input';
import { TopbarActions } from '../../core/topbar';
import { Icon } from '../../ui/icon';

@Component({
  selector: 'app-new-analysis',
  imports: [FormsModule, DecimalPipe, Topology, TagInput, TopbarActions, Icon],
  templateUrl: './new-analysis.html',
  host: { '(window:beforeunload)': 'warnIfUnsaved($event)' },
})
export class NewAnalysisComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);

  name = '';
  services = signal<string[]>([]);
  serviceDraft = '';
  database = '';
  communication = '';

  analysisMode = signal<'BASIC' | 'ADVANCED'>('BASIC');
  backendFramework = '';
  language = '';
  frameworkVersion = '';
  authMechanism = '';
  files = signal<UploadedFile[]>([]);
  uploadErrors = signal<string[]>([]);
  dragging = signal(false);
  formError = signal('');
  nameError = signal('');
  submitting = signal(false);

  readonly frameworks = ['Spring Boot', 'Node.js / Express', 'Django', 'FastAPI', 'Other'];
  readonly languages = ['Java', 'Python', 'JavaScript / TypeScript', 'Other'];
  readonly authOptions = ['JWT', 'OAuth2', 'Keycloak', 'Basic', 'None'];
  readonly databaseIdeas = ['PostgreSQL', 'MongoDB', 'MySQL', 'Redis'];
  readonly communicationIdeas = ['REST', 'Kafka', 'gRPC', 'RabbitMQ'];
  readonly allowedExtensions = ALLOWED_EXTENSIONS.map(e => '.' + e).join(',');
  readonly allowedList = ALLOWED_EXTENSIONS.map(e => '.' + e).join(' ');
  readonly maxFiles = MAX_FILES;
  readonly maxFileKb = MAX_FILE_BYTES / 1024;
  readonly maxTotalKb = MAX_TOTAL_BYTES / 1024;

  totalKb = () => this.files().reduce((sum, f) => sum + f.size, 0) / 1024;
  extension = (name: string) => name.split('.').pop()?.toUpperCase() || '';

  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) ensureSession(this.auth, this.router);
  }

  /** Reload or tab close would silently lose a half-filled form. */
  warnIfUnsaved(event: Event) {
    if (!this.submitting() && (this.name || this.database || this.communication || this.services().length || this.files().length)) {
      event.preventDefault();
    }
  }

  setMode(mode: 'BASIC' | 'ADVANCED') {
    this.analysisMode.set(mode);
    this.formError.set('');
  }

  addService() {
    const names = this.serviceDraft.split(',').map(s => s.trim().slice(0, 100)).filter(Boolean);
    this.services.set([...new Set([...this.services(), ...names])].slice(0, 50));
    this.serviceDraft = '';
  }

  removeService(name: string) { this.services.update(list => list.filter(s => s !== name)); }

  onFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const selected = Array.from(input.files || []);
    input.value = '';
    this.addFiles(selected);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
    this.addFiles(Array.from(event.dataTransfer?.files || []));
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(true);
  }

  /** Reads the chosen files as text only; invalid files are rejected with a message. */
  async addFiles(selected: File[]) {
    const errors: string[] = [];
    for (const f of selected) {
      const content = await f.text();
      const err = validateUpload(f.name, content, f.size, this.files());
      if (err) { errors.push(err); continue; }
      this.files.update(list => [...list, { name: f.name.split(/[\\/]/).pop() || f.name, content, size: f.size }]);
    }
    this.uploadErrors.set(errors);
  }

  removeFile(name: string) { this.files.update(list => list.filter(f => f.name !== name)); }

  submit() {
    if (!isPlatformBrowser(this.platformId) || this.submitting()) return;
    if (this.serviceDraft.trim()) this.addService();

    const trimmed = this.name.trim();
    const nameError = !trimmed ? 'Project name is required.' : trimmed.length > 100 ? 'Project name must be at most 100 characters.' : '';
    this.nameError.set(nameError);
    this.formError.set('');
    if (nameError) { document.getElementById('project-name')?.focus(); return; }

    // Original three inputs plus `services`: same request shape as before.
    const data: any = {
      name: this.name,
      services: this.services(),
      database: this.database,
      communication: this.communication,
      analysisMode: this.analysisMode()
    };
    // JSON stored in PostgreSQL (limited column) never contains file contents.
    const summary: any = { ...data };

    if (this.analysisMode() === 'ADVANCED') {
      data.techStack = {
        backendFramework: this.backendFramework || null,
        language: this.language || null,
        frameworkVersion: this.frameworkVersion.trim() || null,
        authMechanism: this.authMechanism || null
      };
      summary.techStack = data.techStack;
      if (this.files().length) {
        data.files = this.files().map(f => ({ name: f.name, content: f.content }));
        summary.fileNames = this.files().map(f => f.name);
      }
    }

    if (JSON.stringify(summary).length > 5000) {
      this.formError.set('The architecture description is too long to save. Shorten or remove some service names.');
      return;
    }

    this.submitting.set(true);
    this.api.createArchitecture(data).then(res => {
      const projectId = res?.data?.projectId;
      if (!projectId) {
        this.formError.set('The server did not return a project ID. Please try again.');
        this.submitting.set(false);
        return;
      }

      this.api.createProject({
        projectId: projectId,
        projectName: this.name,
        architectureJson: JSON.stringify(summary)
      }).catch(err => console.error('Save project error:', err));

      this.router.navigate(['/analysis', projectId]);
    }).catch(err => {
      console.error('API ERROR:', err);
      this.formError.set(err?.response?.data?.message || 'Submission failed. Please check your inputs and try again.');
      this.submitting.set(false);
    });
  }
}
