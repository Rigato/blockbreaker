import type {
  GameCommands,
  MetaPurchaseError,
  MetaState,
  WorkshopNodeView,
} from '../game/contracts';
import { gameEvents } from '../game/events';
import { en } from '../i18n/en';
import '../styles/workshop.css';

export interface WorkshopDialogOptions {
  root: HTMLElement;
  controller: GameCommands;
  onClose: () => void;
}

type NodeState = 'owned' | 'affordable' | 'locked';

/**
 * Workshop modal: a compact constellation of perk roots and their mod children.
 * The tree groups by base perk, not by price tier, so a mod always lives next to
 * the perk it modifies. All state comes from `getMetaState` / `meta:changed`.
 */
export class WorkshopDialog {
  private readonly controller: GameCommands;
  private readonly onClose: () => void;
  private readonly section: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly list: HTMLElement;
  private readonly counts: HTMLElement;
  private readonly sparks: HTMLElement;
  private readonly status: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly treeButton: HTMLButtonElement;
  private readonly listButton: HTMLButtonElement;
  private readonly affordableButton: HTMLButtonElement;
  private readonly unsubscribeMeta: () => void;
  private readonly unsubscribeKeydown: () => void;

  private openFlag = false;
  private meta: MetaState = {
    sparks: 0,
    nodes: [],
    perksUnlocked: 0,
    perksTotal: 0,
    modsUnlocked: 0,
    modsTotal: 0,
  };
  private selectedId: string | null = null;
  private listMode = false;
  private affordableOnly = false;
  private readonly collapsedBands = new Set<number>();
  private restoreFocus: HTMLElement | null = null;

  constructor(options: WorkshopDialogOptions) {
    this.controller = options.controller;
    this.onClose = options.onClose;

    const section = document.createElement('section');
    this.section = section;
    section.className = 'workshop';
    section.hidden = true;

    const panel = document.createElement('div');
    this.panel = panel;
    panel.className = 'workshop__panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'workshop-title');
    panel.setAttribute('aria-describedby', 'workshop-subtitle');

    const head = document.createElement('header');
    head.className = 'workshop__head';

    const heading = document.createElement('div');
    heading.className = 'workshop__heading';

    const title = document.createElement('h2');
    title.className = 'workshop__title';
    title.id = 'workshop-title';
    title.textContent = en.workshopTitle;

    const sparks = document.createElement('span');
    this.sparks = sparks;
    sparks.id = 'workshop-sparks';
    sparks.className = 'workshop__sparks';
    sparks.textContent = en.workshopSparks.replace('{{sparks}}', '0');

    heading.append(title, sparks);

    const subtitle = document.createElement('p');
    subtitle.className = 'workshop__subtitle';
    subtitle.id = 'workshop-subtitle';
    subtitle.textContent = en.workshopSubtitle;

    const counts = document.createElement('p');
    this.counts = counts;
    counts.className = 'workshop__counts';

    const toolbar = document.createElement('div');
    toolbar.className = 'workshop__toolbar';

    const treeButton = document.createElement('button');
    this.treeButton = treeButton;
    treeButton.type = 'button';
    treeButton.className = 'workshop__toggle';
    treeButton.textContent = en.workshopTree;
    treeButton.dataset.mode = 'tree';

    const listButton = document.createElement('button');
    this.listButton = listButton;
    listButton.type = 'button';
    listButton.className = 'workshop__toggle';
    listButton.textContent = en.workshopList;
    listButton.dataset.mode = 'list';

    const affordableButton = document.createElement('button');
    this.affordableButton = affordableButton;
    affordableButton.type = 'button';
    affordableButton.className = 'workshop__toggle workshop__toggle--filter';
    affordableButton.textContent = en.workshopAffordable;
    affordableButton.setAttribute('aria-pressed', 'false');

    toolbar.append(treeButton, listButton, affordableButton);
    head.append(heading, subtitle, counts, toolbar);

    const status = document.createElement('p');
    this.status = status;
    status.id = 'workshop-status';
    status.className = 'workshop__status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    const list = document.createElement('div');
    this.list = list;
    list.className = 'workshop__list';
    list.addEventListener('click', this.handleListClick);

    const detail = document.createElement('div');
    this.detail = detail;
    detail.className = 'workshop__detail';
    detail.addEventListener('click', this.handleDetailClick);

    const closeButton = document.createElement('button');
    this.closeButton = closeButton;
    closeButton.type = 'button';
    closeButton.id = 'workshop-close';
    closeButton.className = 'workshop__close';
    closeButton.textContent = en.workshopClose;
    closeButton.addEventListener('click', this.handleClose);

    panel.append(head, status, list, detail, closeButton);
    section.append(panel);
    options.root.append(section);

    treeButton.addEventListener('click', this.handleTreeMode);
    listButton.addEventListener('click', this.handleListMode);
    affordableButton.addEventListener('click', this.handleAffordableToggle);

    this.unsubscribeMeta = gameEvents.on('meta:changed', this.handleMetaChanged);
    this.unsubscribeKeydown = this.listenKeys();
  }

  open(): void {
    if (!this.openFlag) {
      this.restoreFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    this.openFlag = true;
    this.meta = this.controller.getMetaState();
    this.selectedId = this.firstInterestingNodeId();
    this.setStatus('', '');
    this.section.hidden = false;
    this.render();
    this.list.scrollTop = 0;
    window.requestAnimationFrame(() => {
      if (this.openFlag) this.closeButton.focus({ preventScroll: true });
    });
  }

  close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.section.hidden = true;
    if (this.restoreFocus?.isConnected) {
      this.restoreFocus.focus({ preventScroll: true });
    }
    this.restoreFocus = null;
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  dispose(): void {
    this.unsubscribeMeta();
    this.unsubscribeKeydown();
    this.list.removeEventListener('click', this.handleListClick);
    this.detail.removeEventListener('click', this.handleDetailClick);
    this.closeButton.removeEventListener('click', this.handleClose);
    this.treeButton.removeEventListener('click', this.handleTreeMode);
    this.listButton.removeEventListener('click', this.handleListMode);
    this.affordableButton.removeEventListener('click', this.handleAffordableToggle);
    this.section.remove();
  }

  // -- Rendering ------------------------------------------------------------

  private render(): void {
    this.sparks.textContent = en.workshopSparks.replace(
      '{{sparks}}',
      String(this.meta.sparks),
    );
    this.counts.textContent = en.workshopCounts
      .replace('{{perks}}', String(this.meta.perksUnlocked))
      .replace('{{perksTotal}}', String(this.meta.perksTotal))
      .replace('{{mods}}', String(this.meta.modsUnlocked))
      .replace('{{modsTotal}}', String(this.meta.modsTotal));
    this.treeButton.setAttribute('aria-pressed', String(!this.listMode));
    this.listButton.setAttribute('aria-pressed', String(this.listMode));
    this.affordableButton.setAttribute('aria-pressed', String(this.affordableOnly));
    this.list.dataset.mode = this.listMode ? 'list' : 'tree';

    const fragment = document.createDocumentFragment();
    for (const [band, nodes] of this.bands()) {
      const section = document.createElement('section');
      section.className = 'workshop__band';
      section.dataset.band = String(band);
      section.dataset.collapsed = this.collapsedBands.has(band) ? '1' : '0';

      const heading = document.createElement('button');
      heading.type = 'button';
      heading.className = 'workshop__band-title';
      heading.dataset.band = String(band);
      heading.setAttribute(
        'aria-expanded',
        String(!this.collapsedBands.has(band)),
      );
      heading.textContent =
        band === 0
          ? en.workshopStarters
          : en.workshopTier.replace('{{tier}}', String(band));

      const clusters = document.createElement('ul');
      clusters.className = 'workshop__clusters';
      for (const node of nodes) {
        clusters.append(this.buildCluster(node));
      }

      section.append(heading, clusters);
      fragment.append(section);
    }
    this.list.replaceChildren(fragment);
    this.renderDetail();
    this.syncVisibleClusters();
  }

  private bands(): [number, WorkshopNodeView[]][] {
    const map = new Map<number, WorkshopNodeView[]>();
    for (const node of this.meta.nodes) {
      const band = node.tier;
      const list = map.get(band) ?? [];
      list.push(node);
      map.set(band, list);
    }
    return [...map.entries()].sort(([a], [b]) => a - b);
  }

  private buildCluster(node: WorkshopNodeView): HTMLElement {
    const cluster = document.createElement('li');
    cluster.className = 'workshop__cluster';
    cluster.dataset.perkId = node.id;
    cluster.dataset.kind = node.kind;
    cluster.dataset.tier = String(node.tier);

    const main = this.buildNode(node, true);
    cluster.append(main);

    if (node.children.length > 0) {
      const mods = document.createElement('ul');
      mods.className = 'workshop__mods';
      mods.setAttribute('aria-label', `${node.name} mods`);
      for (const child of node.children) {
        const item = document.createElement('li');
        item.className = 'workshop__mod-item';
        item.append(this.buildNode(child, false));
        mods.append(item);
      }
      cluster.append(mods);
    }

    return cluster;
  }

  private buildNode(node: WorkshopNodeView, root: boolean): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = root
      ? 'workshop__node workshop__node--perk'
      : 'workshop__node workshop__node--mod';
    button.dataset.nodeId = node.id;
    button.dataset.kind = node.kind;
    button.dataset.tier = String(node.tier);
    button.dataset.state = this.nodeState(node);
    if (node.id === this.selectedId) button.dataset.selected = '1';

    const name = document.createElement('span');
    name.className = 'workshop__node-name';
    name.textContent = node.name;

    const meta = document.createElement('span');
    meta.className = 'workshop__node-meta';

    if (node.kind === 'mod') {
      const badge = document.createElement('span');
      badge.className = 'workshop__badge';
      badge.textContent = en.workshopMod;
      meta.append(badge);
      if (node.owned) {
        const owned = document.createElement('span');
        owned.className = 'workshop__badge workshop__badge--owned';
        owned.textContent = en.workshopOwned;
        meta.append(owned);
      }
    } else if (node.tier === 0) {
      const badge = document.createElement('span');
      badge.className = 'workshop__badge workshop__badge--starter';
      badge.textContent = en.workshopStarter;
      meta.append(badge);
    } else if (node.owned) {
      const badge = document.createElement('span');
      badge.className = 'workshop__badge workshop__badge--owned';
      badge.textContent = en.workshopOwned;
      meta.append(badge);
    }

    if (node.kind === 'mod' && node.fixed) {
      const fixed = document.createElement('span');
      fixed.className = 'workshop__badge workshop__badge--fixed';
      fixed.textContent = en.workshopFixed;
      meta.append(fixed);
    }

    if (!node.owned && node.cost > 0) {
      const cost = document.createElement('span');
      cost.className = 'workshop__node-cost';
      cost.textContent = en.workshopCost.replace('{{cost}}', String(node.cost));
      meta.append(cost);
    }

    button.append(name, meta);
    button.setAttribute(
      'aria-label',
      this.nodeLabel(node),
    );
    return button;
  }

  private renderDetail(): void {
    const node = this.findNode(this.selectedId);
    if (!node) {
      this.detail.replaceChildren(this.hint());
      return;
    }

    const head = document.createElement('div');
    head.className = 'workshop__detail-head';

    const title = document.createElement('h4');
    title.className = 'workshop__detail-title';
    title.textContent = node.name;

    const kind = document.createElement('span');
    kind.className = 'workshop__detail-kind';
    kind.textContent =
      node.kind === 'mod'
        ? en.workshopMod
        : node.tier === 0
          ? en.workshopStarter
          : en.workshopTier.replace('{{tier}}', String(node.tier));

    head.append(title, kind);

    const description = document.createElement('p');
    description.className = 'workshop__detail-desc';
    description.textContent = node.description;

    const meta = document.createElement('p');
    meta.className = 'workshop__detail-meta';
    if (node.kind === 'mod' && node.parentName) {
      if (node.owned) {
        meta.textContent = `${en.workshopOwned} · ${node.parentName}`;
      } else if (node.available) {
        meta.textContent = `${en.workshopModFor.replace('{{perk}}', node.parentName)} · ${node.cost} Sparks`;
      } else {
        meta.textContent = `${en.workshopRequires.replace('{{perk}}', node.parentName)} · ${node.cost} Sparks`;
      }
    } else if (node.owned) {
      meta.textContent = en.workshopOwned;
    } else {
      meta.textContent = `${node.cost} Sparks`;
    }

    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'workshop__buy';
    buy.dataset.nodeId = node.id;
    buy.disabled = node.owned || !node.available || !node.affordable;
    buy.textContent = node.owned
      ? en.workshopOwned
      : !node.available
        ? en.workshopRequires.replace('{{perk}}', node.parentName ?? '')
        : en.workshopBuy;
    buy.setAttribute('aria-label', `${en.workshopBuy} ${node.name}`);

    const foot = document.createElement('div');
    foot.className = 'workshop__detail-foot';
    if (!node.owned && node.available && !node.affordable) {
      const need = document.createElement('span');
      need.className = 'workshop__detail-need';
      need.textContent = en.workshopNeedMore.replace(
        '{{amount}}',
        String(Math.max(0, node.cost - this.meta.sparks)),
      );
      foot.append(need);
    }
    foot.append(buy);

    this.detail.replaceChildren(head, description, meta, foot);
  }

  private hint(): HTMLElement {
    const hint = document.createElement('p');
    hint.className = 'workshop__detail-hint';
    hint.textContent = en.workshopSelectHint;
    return hint;
  }

  private nodeState(node: WorkshopNodeView): NodeState {
    if (node.owned) return 'owned';
    if (node.available && node.affordable) return 'affordable';
    return 'locked';
  }

  private nodeLabel(node: WorkshopNodeView): string {
    if (node.owned) {
      return `${node.name}, ${
        node.kind === 'mod' ? `${en.workshopMod} ${en.workshopOwned}` : en.workshopOwned
      }`;
    }
    if (!node.available && node.parentName) {
      return `${node.name}, ${en.workshopRequires.replace('{{perk}}', node.parentName)}`;
    }
    return `${node.name}, ${node.cost} Sparks`;
  }

  private findNode(id: string | null): WorkshopNodeView | null {
    if (!id) return null;
    for (const node of this.meta.nodes) {
      if (node.id === id) return node;
      const child = node.children.find((candidate) => candidate.id === id);
      if (child) return child;
    }
    return null;
  }

  private firstInterestingNodeId(): string | null {
    for (const node of this.meta.nodes) {
      if (!node.owned && node.available && node.affordable) return node.id;
      const child = node.children.find(
        (candidate) => !candidate.owned && candidate.available && candidate.affordable,
      );
      if (child) return child.id;
    }
    return this.meta.nodes[0]?.id ?? null;
  }

  private syncVisibleClusters(): void {
    for (const cluster of Array.from(
      this.list.querySelectorAll<HTMLElement>('.workshop__cluster'),
    )) {
      const perkId = cluster.dataset.perkId;
      const node = this.findNode(perkId ?? null);
      if (!node) continue;
      const visible =
        !this.affordableOnly ||
        (!node.owned && node.available && node.affordable) ||
        node.children.some(
          (child) => !child.owned && child.available && child.affordable,
        );
      cluster.hidden = !visible;
    }
  }

  // -- Buying ---------------------------------------------------------------

  private applyMeta(meta: MetaState): void {
    const scrollTop = this.list.scrollTop;
    this.meta = meta;
    this.render();
    this.list.scrollTop = scrollTop;
  }

  private buy(id: string): void {
    const node = this.findNode(id);
    const result = this.controller.purchasePerkUnlock(id);
    if (!result.ok) {
      this.setStatus(
        this.errorMessage(result.error, node?.parentName ?? ''),
        'error',
      );
      return;
    }

    this.selectedId = id;
    this.applyMeta(result.meta);
    this.setStatus(
      en.workshopStatusBought.replace('{{name}}', node?.name ?? id),
      'success',
    );
    const buyButton = this.detail.querySelector<HTMLButtonElement>('.workshop__buy');
    if (buyButton && !buyButton.disabled) {
      buyButton.focus({ preventScroll: true });
    } else {
      this.closeButton.focus({ preventScroll: true });
    }
  }

  private errorMessage(error: MetaPurchaseError | undefined, parentName: string): string {
    switch (error) {
      case 'owned':
        return en.workshopStatusOwned;
      case 'insufficient':
        return en.workshopStatusInsufficient;
      case 'requires':
        return en.workshopStatusRequires.replace('{{perk}}', parentName);
      case 'unknown':
      default:
        return en.workshopStatusUnknown;
    }
  }

  private setStatus(text: string, tone: '' | 'success' | 'error'): void {
    this.status.textContent = text;
    if (tone === '') delete this.status.dataset.tone;
    else this.status.dataset.tone = tone;
  }

  // -- Events ---------------------------------------------------------------

  private readonly handleListClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Element)) return;

    const band = event.target.closest<HTMLButtonElement>('.workshop__band-title');
    if (band) {
      const index = Number(band.dataset.band);
      if (this.collapsedBands.has(index)) this.collapsedBands.delete(index);
      else this.collapsedBands.add(index);
      const section = band.closest<HTMLElement>('.workshop__band');
      if (section) {
        section.dataset.collapsed = this.collapsedBands.has(index) ? '1' : '0';
      }
      band.setAttribute(
        'aria-expanded',
        String(!this.collapsedBands.has(index)),
      );
      return;
    }

    const button = event.target.closest<HTMLButtonElement>('[data-node-id]');
    if (!button) return;
    const id = button.dataset.nodeId;
    if (!id) return;
    this.selectedId = id;
    for (const node of Array.from(
      this.list.querySelectorAll<HTMLElement>('[data-node-id]'),
    )) {
      if (node.dataset.nodeId === id) node.dataset.selected = '1';
      else delete node.dataset.selected;
    }
    this.renderDetail();
    const detailBuy = this.detail.querySelector<HTMLButtonElement>('.workshop__buy');
    detailBuy?.focus({ preventScroll: true });
  };

  private readonly handleDetailClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('.workshop__buy');
    if (!button || button.disabled) return;
    const id = button.dataset.nodeId;
    if (id) this.buy(id);
  };

  private readonly handleTreeMode = (): void => {
    this.listMode = false;
    this.render();
  };

  private readonly handleListMode = (): void => {
    this.listMode = true;
    this.render();
  };

  private readonly handleAffordableToggle = (): void => {
    this.affordableOnly = !this.affordableOnly;
    this.render();
  };

  private readonly handleMetaChanged = (meta: MetaState): void => {
    if (!this.openFlag) return;
    this.applyMeta(meta);
  };

  private readonly handleClose = (): void => {
    this.close();
    this.onClose();
  };

  // -- Keyboard -------------------------------------------------------------

  private listenKeys(): () => void {
    const handler = (event: KeyboardEvent): void => {
      if (!this.openFlag) return;
      this.trapTab(event);
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.handleClose();
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.stopPropagation();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }

  private trapTab(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const focusable = Array.from(
      this.panel.querySelectorAll<HTMLButtonElement>(
        'button:not(:disabled):not([hidden])',
      ),
    ).filter((button) => !button.closest('[hidden]'));
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus({ preventScroll: true });
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  }
}
