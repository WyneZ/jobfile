import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ServerWake } from './core/http';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <router-outlet />
    <div role="status">
      @if (wake.slow()) {
        <p class="wake">Waking the server. This can take up to a minute after a quiet spell.</p>
      }
    </div>
  `,
})
export class App {
  protected readonly wake = inject(ServerWake);
}
