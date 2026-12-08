import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Brand } from '../../ui/brand';
import { Icon } from '../../ui/icon';
import { HeroArt } from '../../ui/hero-art';
import { LiveBackground } from '../../ui/live-bg';
import { ProductPreview } from '../../ui/product-preview';

@Component({
  selector: 'app-home',
  imports: [RouterLink, Brand, Icon, ProductPreview, HeroArt, LiveBackground],
  templateUrl: './home.html',
  host: { '(document:keydown.escape)': 'open.set(false)' },
})
export class HomeComponent {
  open = signal(false);
  readonly year = new Date().getFullYear();
  readonly links = [
    ['product', 'Product'], ['capabilities', 'Capabilities'], ['how', 'How it works'], ['technology', 'Technology'],
  ];
  readonly capabilities = [
    { icon: 'shield', title: 'Security and architecture assessment', text: 'A 0 to 100 architecture score and findings rated Critical, High, Medium or Low, each with root cause and impact.' },
    { icon: 'flow', title: 'Basic and Advanced analysis', text: 'Start with services, databases and communication patterns. Add framework, authentication and source files for more context.' },
    { icon: 'folder', title: 'Your own history', text: 'Projects, reports and generated fixes are saved per user, with ownership checked by the backend.' },
    { icon: 'key', title: 'Single sign-on', text: 'Google sign-in through Keycloak with OAuth2, and tokens validated at the API gateway.' },
  ];
  readonly steps = [
    ['Submit architecture', 'Describe services, data stores and how they talk.'],
    ['Queue on Kafka', 'The request is processed asynchronously.'],
    ['Retrieve documentation', 'Relevant passages are pulled from ChromaDB.'],
    ['Analyze with Mistral AI', 'Output is validated, and citations are checked against what was retrieved.'],
    ['Read the report', 'Score, findings, evidence and recommended actions.'],
    ['Generate a fix', 'Review a proposed Java, Spring Boot or YAML change.'],
  ];
  readonly technology = [
    { icon: 'monitor', group: 'Interface', items: ['Angular', 'TypeScript'] },
    { icon: 'server', group: 'Services', items: ['Spring Boot', 'Spring Cloud', 'Kafka'] },
    { icon: 'spark', group: 'AI and retrieval', items: ['FastAPI', 'ChromaDB', 'Mistral AI'] },
    { icon: 'database', group: 'Data', items: ['PostgreSQL', 'MongoDB'] },
    { icon: 'cloud', group: 'Identity and delivery', items: ['Keycloak', 'Docker', 'GCP'] },
  ];
}
