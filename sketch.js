
const MAP_W = 3200;
const MAP_H = 3200;

let gameState;
let cam = { x: 0, y: 0 };
let player;
let mouseHeld = false;
let boids = [];
let boidAmount = 300;

const XP_THRESHOLDS = [
  100, 200, 300, 
  500, 700, 900,
  1200, 1500, 1800, 2100,
  2600, 3100, 3600, 4100,
  4800, 5500, 6200,
  6900, 7900
];

class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2;
    this.speed = 10.0;
    this.size = 20;
  }

  update(p, cam, mouseHeld) {
    if (mouseHeld) {
      let mx = p.mouseX + cam.x;
      let my = p.mouseY + cam.y;
      let dx = mx - this.x, dy = my - this.y;
      let d  = Math.sqrt(dx * dx + dy * dy);
      if (d > 6) {
        let target = Math.atan2(dy, dx), da = target - this.angle;
        while (da >  Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        this.angle += da * 0.12;
        this.vx += Math.cos(this.angle) * 0.08*this.speed;
        this.vy += Math.sin(this.angle) * 0.08*this.speed;
      }
    }

    // 拖拽
    this.vx *= 0.94;
    this.vy *= 0.94;

    // 速度上限
    let spd = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (spd > this.speed) {
      this.vx = this.vx / spd * this.speed;
      this.vy = this.vy / spd * this.speed;
    }

    // 更新位置
    this.x = p.constrain(this.x + this.vx, this.size, MAP_W - this.size);
    this.y = p.constrain(this.y + this.vy, this.size, MAP_H - this.size);
  }

  draw(p) {
    p.push();
    p.translate(this.x, this.y);
    p.rotate(this.angle);
    p.fill(100, 180, 255);
    p.noStroke();
    p.triangle(this.size * 1.1, 0, -this.size * 0.8, -this.size * 0.65, -this.size * 0.8, this.size * 0.65);
    p.pop();
  }
}
class GameState {
  constructor() {
    this.score = 0;
    this.hp = 100;
    this.maxHp = 1000;
    this.xp = 0;
    this.level = 1;
  }
  update(p) {
  // Regen 2% hp per second (60fps)
    if (this.hp < this.maxHp) {
      this.hp += this.maxHp * 0.02 / 60;
      this.hp = Math.min(this.hp, this.maxHp); // cap at maxHp
    }
  }
  addScore(points) {
    this.score += points;
    this.xp += points;

    // Check level up
    let threshold = XP_THRESHOLDS[this.level - 1];
    if (threshold && this.xp >= threshold) {
      this.xp -= threshold;
      this.level++;
      return true; // level up triggered
    }
    return false;
  }

  draw(p, minimap) {
    let barMaxW = p.width;
    let barW    = (this.maxHp / 2000) * barMaxW; // scales with max hp
    let centerX = p.width / 2;
    let hpY     = p.height - 24;
    let xpY     = p.height - 34;

    // HP bar background
    p.noStroke();
    p.fill(40, 40, 40);
    p.rect(centerX - barW / 2, hpY, barW, 6);

    // HP bar fill
    p.fill(255, 255, 255);
    p.rect(centerX - barW / 2, hpY, barW * (this.hp / this.maxHp), 6);

    // XP bar background (fixed width)
    let xpBarW = 200;
    p.fill(30, 30, 60);
    p.rect(centerX - xpBarW / 2, xpY, xpBarW, 3, 2);

    // XP bar fill
    let threshold = XP_THRESHOLDS[this.level - 1] || XP_THRESHOLDS[XP_THRESHOLDS.length - 1];
    let xpPct = this.xp / threshold;
    p.fill(100, 180, 255);
    p.rect(centerX - xpBarW / 2, xpY, xpBarW * xpPct, 3, 2);

    // Score (below minimap)
    p.fill(200, 200, 200);
    p.textSize(12);
    p.textAlign(p.LEFT, p.TOP);
    p.text('SCORE  ' + this.score, minimap.pad, minimap.pad + minimap.h + 8);
  }
}
class Boid{//bird-oid object
 constructor(p, x, y) {
    this.x = x;
    this.y = y;
    let ang = p.random(p.TWO_PI);
    let spd = p.random(2, 3);
    this.vx = Math.cos(ang) * spd;
    this.vy = Math.sin(ang) * spd;
    this.size = 7;
    this.speed = 5.0;
    this.alive = true;
    this.wanderOffset = p.random(1000);
  }

  update(p, others, player, t) {

    // 逃跑
    let pdx = player.x - this.x;
    let pdy = player.y - this.y;
    let playerDistance = Math.sqrt(pdx * pdx + pdy * pdy);
    if (playerDistance < 200) {
      let fx = -(pdx / playerDistance) * 1.5;
      let fy = -(pdy / playerDistance) * 1.5;
      this.vx += fx*0.3;
      this.vy += fy*0.3;
    }

    // seperate
    let sx = 0, sy = 0, scnt = 0;
    // align
    let ax = 0, ay = 0, acnt = 0;
    // center
    let cX = 0, cY = 0, ccnt = 0;

    for (let o of others) {
      if (o === this) continue;
      let odx = this.x - o.x;
      let ody = this.y - o.y;
      let otherDistance = Math.sqrt(odx * odx + ody * ody);

      // 分离 (50以内推开)
      if (otherDistance < 50 && otherDistance > 0) {
        let f = (80 - otherDistance) / 50;
        sx += (odx / otherDistance) * f;
        sy += (ody / otherDistance) * f;
        scnt++;
      }
      
      // 对齐 (75以内跟随速度方向)
      if (otherDistance < 75) {
        ax += o.vx;
        ay += o.vy;
        acnt++;
      }

      // 聚合 (75以内靠近中心)
      if (otherDistance < 75) {
        cX += o.x;
        cY += o.y;
        ccnt++;
      }
    }

    if (scnt > 0) { this.vx += (sx / scnt) * 0.5;  this.vy += (sy / scnt) * 0.5; }
    if (acnt > 0) { this.vx += (ax / acnt) * 0.06; this.vy += (ay / acnt) * 0.06; }
    if (ccnt > 0) {
      this.vx += (cX / ccnt - this.x) * 0.005;
      this.vy += (cY / ccnt - this.y) * 0.005;
    }
    if (scnt === 0 && acnt === 0 && ccnt === 0) {
    this.vx += Math.cos(Math.atan2(this.vy, this.vx)) * 0.3;
    this.vy += Math.sin(Math.atan2(this.vy, this.vx)) * 0.3;
    }
    //随机走动

    this.vx += p.random(-0.1, 0.1);
    this.vy += p.random(-0.1, 0.1);

    // 边界斥力
    let M = 200, BF = 16;
    if (this.x < M)         this.vx += BF / Math.max(this.x, 1);
    if (this.x > MAP_W - M) this.vx -= BF / Math.max(MAP_W - this.x, 1);
    if (this.y < M)         this.vy += BF / Math.max(this.y, 1);
    if (this.y > MAP_H - M) this.vy -= BF / Math.max(MAP_H - this.y, 1);

    // 限速
    let spd = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (spd > this.speed) {
      this.vx = this.vx / spd * this.speed;
      this.vy = this.vy / spd * this.speed;
    }

    // 拖拽
    this.vx *= 0.94;
    this.vy *= 0.94;

    // 更新位置
    this.x = p.constrain(this.x + this.vx, this.size, MAP_W - this.size);
    this.y = p.constrain(this.y + this.vy, this.size, MAP_H - this.size);

    }
  
  checkEat(player){
    let dx = player.x - this.x;
    let dy = player.y - this.y;
    let d = Math.sqrt(dx * dx + dy * dy);
    if (d < player.size + this.size) {
      this.alive = false;
    }
  }
  draw(p) {
    p.push();
    p.translate(this.x, this.y);
    p.rotate(Math.atan2(this.vy, this.vx));
    p.fill(255);
    p.noStroke();
    p.triangle(this.size * 1.1, 0, -this.size * 0.8, -this.size * 0.65, -this.size * 0.8, this.size * 0.65);
    p.pop();
  }
}

class miniMap {
  constructor() {
    this.w = 200;
    this.h = 200;
    this.pad = 16;
  }

  draw(p, player, cam, boids) {
    let sx = this.w / MAP_W;
    let sy = this.h / MAP_H;

    // Background (semi-transparent)
    p.fill(12, 12, 22, 160);
    p.stroke(55, 55, 85);
    p.strokeWeight(1);
    p.rect(this.pad, this.pad, this.w, this.h, 4);

    // Boids
    p.noStroke();
    p.fill(255, 255, 255, 150);
    for (let b of boids) {
      if (!b.alive) continue;
      p.ellipse(this.pad + b.x * sx, this.pad + b.y * sy, 2.5, 2.5);
    }

    // Viewport
    p.noFill();
    p.stroke(100, 180, 255, 150);
    p.rect(this.pad + cam.x * sx, this.pad + cam.y * sy, p.width * sx, p.height * sy, 2);

    // Player
    p.noStroke();
    p.fill(100, 180, 255);
    p.ellipse(this.pad + player.x * sx, this.pad + player.y * sy, 5, 5);
  }
}


new p5(function(p) {

  p.setup = function() {
    let cnv = p.createCanvas(p.windowWidth, p.windowHeight);
    cnv.style('display', 'block');
    cnv.style('position', 'fixed');
    cnv.style('top', '0');
    cnv.style('left', '0');
    player = new Player(MAP_W / 2, MAP_H / 2);
    minimap = new miniMap();
    gameState = new GameState();
    for (let i = 0; i < boidAmount; i++) {
       boids.push(new Boid(p, p.random(MAP_W), p.random(MAP_H)));
    }   
    
  };

  p.windowResized = function() {
    p.resizeCanvas(p.windowWidth, p.windowHeight);
  };

  p.mousePressed  = function() { if (p.mouseButton === p.LEFT) mouseHeld = true; };
  p.mouseReleased = function() { if (p.mouseButton === p.LEFT) mouseHeld = false; };

  p.draw = function() {
    p.background(10, 10, 18);

    // 摄像机跟随玩家
    cam.x = p.constrain(player.x - p.width  / 2, 0, MAP_W - p.width);
    cam.y = p.constrain(player.y - p.height / 2, 0, MAP_H - p.height);

    p.push();
    p.translate(-cam.x, -cam.y);

    // 网格
    p.stroke(22, 22, 35);
    p.strokeWeight(1);
    for (let x = 0; x < MAP_W; x += 150) p.line(x, 0, x, MAP_H);
    for (let y = 0; y < MAP_H; y += 150) p.line(0, y, MAP_W, y);

    // 地图边框
    p.noFill();
    p.stroke(60, 60, 90);
    p.strokeWeight(2);
    p.rect(0, 0, MAP_W, MAP_H);
    
    // 玩家
    player.update(p, cam, mouseHeld);
    player.draw(p);
    let t = p.frameCount * 0.008;
    for (let b of boids) {
      if (!b.alive) continue;
      b.update(p, boids, player, t);
      b.checkEat(player);
      if (!b.alive) { 
        gameState.addScore(10);
      }
      b.draw(p);
    }
    p.pop();
    minimap.draw(p, player, cam, boids);
    gameState.update(p);
    gameState.draw(p, minimap);
    if (p.frameCount % 300 === 0) {
      let aliveBoids = boids.filter(function(b) { return b.alive; }).length;
      let toSpawn = (boidAmount - aliveBoids)*0.5;
      for (let i = 0; i < toSpawn; i++) {
        boids.push(new Boid(p, p.random(MAP_W), p.random(MAP_H)));
      }
    }
  };
});