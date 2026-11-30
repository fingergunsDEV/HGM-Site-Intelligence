/**
 * Site Intelligence Platform — Pure HTML5 Canvas Link Graph
 * Interactive internal link topology network with physics force simulation.
 */

class LinkGraphVisualizer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.nodes = [];
    this.edges = [];
    this.pagesCache = [];
    this.selectedNode = null;
    this.draggedNode = null;
    this.animationId = null;
    this.isDragging = false;
    this.hoverNode = null;

    this.initCanvasSize();
    this.attachEvents();
  }

  initCanvasSize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(320, rect.width || 800);
    this.height = Math.max(320, rect.height || 520);
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  attachEvents() {
    window.addEventListener('resize', () => {
      this.initCanvasSize();
      this.draw();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      const pos = this.getMousePos(e);
      const clicked = this.getNodeAt(pos.x, pos.y);
      if (clicked) {
        this.draggedNode = clicked;
        this.selectedNode = clicked;
        this.isDragging = true;
        if (this.onSelectNode) this.onSelectNode(clicked);
      }
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const pos = this.getMousePos(e);
      if (this.isDragging && this.draggedNode) {
        this.draggedNode.x = pos.x;
        this.draggedNode.y = pos.y;
        this.draggedNode.vx = 0;
        this.draggedNode.vy = 0;
        this.draw();
      } else {
        this.hoverNode = this.getNodeAt(pos.x, pos.y);
        this.canvas.style.cursor = this.hoverNode ? 'pointer' : 'default';
        this.draw();
      }
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
      this.draggedNode = null;
    });
  }

  getMousePos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  getNodeAt(x, y) {
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i];
      const dist = Math.hypot(n.x - x, n.y - y);
      if (dist <= n.radius + 6) return n;
    }
    return null;
  }

  resetLayout() {
    this.initCanvasSize();
    this.setData(this.pagesCache);
  }

  setData(pages) {
    this.pagesCache = pages || [];
    this.nodes = [];
    this.edges = [];
    if (!pages || pages.length === 0) {
      this.draw();
      return;
    }

    const nodeMap = new Map();
    const centerX = this.width / 2;
    const centerY = this.height / 2;

    pages.forEach((page, i) => {
      const angle = (i / pages.length) * Math.PI * 2;
      const radiusDist = 90 + (i % 4) * 38;
      const inlinks = page.inlinksCount || 0;
      const radius = Math.min(22, Math.max(8, 8 + inlinks * 1.1));
      const score = page.comprehensiveScore ?? page.healthScore ?? 80;

      let color = '#38bdf8';
      if (page.pageType === 'TechArticle') color = '#a855f7';
      else if (page.pageType === 'Service') color = '#10b981';
      else if (page.pageType === 'LocalBusiness') color = '#f59e0b';
      if (score < 60) color = '#f43f5e';

      const node = {
        id: page.url,
        url: page.url,
        title: page.title || 'Page',
        pageType: page.pageType || 'WebPage',
        score,
        inlinks,
        outlinks: page.outlinksCount || 0,
        radius,
        color,
        x: centerX + Math.cos(angle) * radiusDist,
        y: centerY + Math.sin(angle) * radiusDist,
        vx: 0,
        vy: 0
      };
      this.nodes.push(node);
      nodeMap.set(page.url, node);
    });

    pages.forEach((page) => {
      const source = nodeMap.get(page.url);
      if (!source) return;
      (page.extractedLinks || []).forEach((targetUrl) => {
        const target = nodeMap.get(targetUrl);
        if (target && target !== source) {
          this.edges.push({ source, target });
        }
      });
    });

    this.startSimulation();
  }

  startSimulation() {
    if (this.animationId) cancelAnimationFrame(this.animationId);

    let iterations = 0;
    const tick = () => {
      this.updatePhysics();
      this.draw();
      iterations++;
      if (iterations < 260 || this.isDragging) {
        this.animationId = requestAnimationFrame(tick);
      }
    };
    this.animationId = requestAnimationFrame(tick);
  }

  updatePhysics() {
    const kRepel = 850;
    const kSpring = 0.035;
    const springLength = 110;
    const damping = 0.84;

    for (let i = 0; i < this.nodes.length; i++) {
      for (let j = i + 1; j < this.nodes.length; j++) {
        const n1 = this.nodes[i];
        const n2 = this.nodes[j];
        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < 280) {
          const force = kRepel / (dist * dist);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          n1.vx -= fx;
          n1.vy -= fy;
          n2.vx += fx;
          n2.vy += fy;
        }
      }
    }

    for (const edge of this.edges) {
      const n1 = edge.source;
      const n2 = edge.target;
      const dx = n2.x - n1.x;
      const dy = n2.y - n1.y;
      const dist = Math.hypot(dx, dy) || 1;
      const force = (dist - springLength) * kSpring;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      n1.vx += fx;
      n1.vy += fy;
      n2.vx -= fx;
      n2.vy -= fy;
    }

    const cx = this.width / 2;
    const cy = this.height / 2;
    for (const node of this.nodes) {
      if (node === this.draggedNode) continue;
      node.vx += (cx - node.x) * 0.005;
      node.vy += (cy - node.y) * 0.005;

      node.vx *= damping;
      node.vy *= damping;
      node.x += node.vx;
      node.y += node.vy;

      node.x = Math.max(node.radius + 16, Math.min(this.width - node.radius - 16, node.x));
      node.y = Math.max(node.radius + 16, Math.min(this.height - node.radius - 24, node.y));
    }
  }

  draw() {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.width, this.height);

    // Draw Edges
    this.ctx.lineWidth = 1.25;
    for (const edge of this.edges) {
      const highlighted =
        this.hoverNode && (edge.source === this.hoverNode || edge.target === this.hoverNode);
      this.ctx.beginPath();
      this.ctx.moveTo(edge.source.x, edge.source.y);
      this.ctx.lineTo(edge.target.x, edge.target.y);
      this.ctx.strokeStyle = highlighted ? 'rgba(56, 189, 248, 0.8)' : 'rgba(148, 163, 184, 0.25)';
      this.ctx.stroke();
    }

    // Draw Nodes
    for (const node of this.nodes) {
      const isSelected = this.selectedNode === node;
      const isHovered = this.hoverNode === node;

      this.ctx.beginPath();
      this.ctx.arc(node.x, node.y, node.radius + (isSelected || isHovered ? 3 : 0), 0, Math.PI * 2);
      this.ctx.fillStyle = node.color;
      this.ctx.fill();

      if (isSelected || isHovered) {
        this.ctx.lineWidth = 2.5;
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.stroke();
      }

      if (node.inlinks >= 1 || isSelected || isHovered || this.nodes.length <= 20) {
        this.ctx.font = '11px Inter, sans-serif';
        this.ctx.fillStyle = '#e2e8f0';
        this.ctx.textAlign = 'center';
        let label = '/';
        try {
          const parsed = new URL(node.url);
          label = parsed.pathname === '/' ? parsed.hostname : parsed.pathname;
        } catch {
          label = node.url.split('/').pop() || 'home';
        }
        if (label.length > 22) label = label.slice(0, 20) + '...';
        this.ctx.fillText(label, node.x, node.y + node.radius + 14);
      }
    }
  }
}

window.LinkGraphVisualizer = LinkGraphVisualizer;
