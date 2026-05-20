// ===== КОНСТАНТЫ И КОНФИГУРАЦИЯ =====
const GRID_SIZE = 40;
const GRID_COLS = 20;
const GRID_ROWS = 15;

const BUILDING_TYPES = {
    townhall: { name: 'Ратуша', icon: '🏛️', width: 4, height: 4, cost: 1000, health: 500, production: null, level: 1 },
    goldmine: { name: 'Золотой рудник', icon: '⛏️', width: 3, height: 3, cost: 150, health: 200, production: 'gold', rate: 50, level: 1 },
    elixircollector: { name: 'Сборщик эликсира', icon: '🧪', width: 3, height: 3, cost: 200, health: 200, production: 'elixir', rate: 40, level: 1 },
    barracks: { name: 'Казарма', icon: '🏕️', width: 3, height: 3, cost: 250, health: 300, production: null, level: 1 },
    cannon: { name: 'Пушка', icon: '🔫', width: 2, height: 2, cost: 300, health: 250, damage: 30, range: 150, level: 1 },
    archertower: { name: 'Башня лучников', icon: '🏹', width: 2, height: 2, cost: 400, health: 200, damage: 20, range: 200, level: 1 },
    wall: { name: 'Стена', icon: '🧱', width: 1, height: 1, cost: 50, health: 100, level: 1 },
    goldstorage: { name: 'Хранилище золота', icon: '🏦', width: 3, height: 3, cost: 300, health: 300, capacity: 5000, level: 1 },
    elixirstorage: { name: 'Хранилище эликсира', icon: '🛢️', width: 3, height: 3, cost: 300, health: 300, capacity: 5000, level: 1 }
};

const UNIT_TYPES = {
    barbarian: { name: 'Варвар', icon: '🗡️', cost: 25, damage: 20, health: 50, speed: 2, range: 20 },
    archer: { name: 'Лучник', icon: '🏹', cost: 30, damage: 15, health: 30, speed: 1.5, range: 100 },
    giant: { name: 'Гигант', icon: '🧌', cost: 100, damage: 40, health: 200, speed: 1, range: 20 }
};

// ===== СОСТОЯНИЕ ИГРЫ =====
class GameState {
    constructor() {
        this.resources = {
            gold: 1000,
            elixir: 1000,
            gems: 50
        };
        this.buildings = [];
        this.army = {
            barbarian: 0,
            archer: 0,
            giant: 0
        };
        this.playerLevel = 1;
        this.playerName = 'Игрок';
        this.selectedBuilding = null;
        this.placingBuilding = null;

        this.loadGame();
        this.initStarterBase();
    }

    initStarterBase() {
        if (this.buildings.length === 0) {
            this.buildings.push({
                type: 'townhall',
                x: 8,
                y: 6,
                level: 1,
                health: BUILDING_TYPES.townhall.health
            });
        }
    }

    saveGame() {
        const saveData = {
            resources: this.resources,
            buildings: this.buildings,
            army: this.army,
            playerLevel: this.playerLevel,
            playerName: this.playerName,
            lastSave: Date.now()
        };
        localStorage.setItem('clashGame', JSON.stringify(saveData));
    }

    loadGame() {
        const saved = localStorage.getItem('clashGame');
        if (saved) {
            try {
                const data = JSON.parse(saved);
                this.resources = data.resources || this.resources;
                this.buildings = data.buildings || [];
                this.army = data.army || this.army;
                this.playerLevel = data.playerLevel || 1;
                this.playerName = data.playerName || 'Игрок';
            } catch (e) {
                console.error('Ошибка загрузки:', e);
            }
        }
    }

    addResource(type, amount) {
        this.resources[type] += amount;
        this.saveGame();
        game.updateUI();
    }

    spendResource(type, amount) {
        if (this.resources[type] >= amount) {

            this.resources[type] -= amount;
            this.saveGame();
            game.updateUI();
            return true;
        }
        return false;
    }
}

// ===== ОСНОВНОЙ ИГРОВОЙ КЛАСС =====
class Game {
    constructor() {
        this.state = new GameState();
        this.canvas = document.getElementById('base-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.battleCanvas = document.getElementById('battle-canvas');
        this.battleCtx = this.battleCanvas.getContext('2d');
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.updateUI();
        this.drawBase();
        this.startResourceProduction();
        
        // Автосохранение каждые 30 секунд
        setInterval(() => this.state.saveGame(), 30000);
    }

    setupEventListeners() {
        // Переключение вкладок
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.panel-content').forEach(p => p.classList.remove('active'));
                
                e.target.classList.add('active');
                const tab = e.target.dataset.tab;
                document.getElementById(`${tab}-panel`).classList.add('active');
            });
        });

        // Выбор зданий для постройки
        document.querySelectorAll('.building-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const buildingType = e.currentTarget.dataset.building;

                this.selectBuildingForPlacement(buildingType);
                
                document.querySelectorAll('.building-item').forEach(i => i.classList.remove('selected'));
                e.currentTarget.classList.add('selected');
            });
        });

        // Клик по канвасу
        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = Math.floor((e.clientX - rect.left) / GRID_SIZE);
            const y = Math.floor((e.clientY - rect.top) / GRID_SIZE);
            
            if (this.state.placingBuilding) {
                this.placeBuilding(x, y);
            } else {
                this.selectBuildingAt(x, y);
            }
        });

        // Обучение юнитов
        document.querySelectorAll('.train-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const unitType = e.target.closest('.unit-item').dataset.unit;
                this.trainUnit(unitType);
            });
        });

        // Модальное окно зданий
        const modal = document.getElementById('building-modal');
        const closeBtn = modal.querySelector('.close');
        closeBtn.addEventListener('click', () => modal.style.display = 'none');
        
        document.getElementById('upgrade-btn').addEventListener('click', () => this.upgradeBuilding());
        document.getElementById('collect-btn').addEventListener('click', () => this.collectResources());
        document.getElementById('remove-btn').addEventListener('click', () => this.removeBuilding());

        // Атака
        document.getElementById('find-opponent-btn').addEventListener('click', () => this.findOpponent());
        document.getElementById('attack-btn').addEventListener('click', () => this.startBattle());
        document.getElementById('skip-btn').addEventListener('click', () => this.findOpponent());
    }


    updateUI() {
        document.getElementById('gold-amount').textContent = this.state.resources.gold;
        document.getElementById('elixir-amount').textContent = this.state.resources.elixir;
        document.getElementById('gems-amount').textContent = this.state.resources.gems;
        document.getElementById('player-level').textContent = this.state.playerLevel;
        
        document.getElementById('barbarian-count').textContent = this.state.army.barbarian;
        document.getElementById('archer-count').textContent = this.state.army.archer;
        document.getElementById('giant-count').textContent = this.state.army.giant;
    }

    drawBase() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Сетка
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        this.ctx.lineWidth = 1;
        for (let i = 0; i <= GRID_COLS; i++) {
            this.ctx.beginPath();
            this.ctx.moveTo(i * GRID_SIZE, 0);
            this.ctx.lineTo(i * GRID_SIZE, GRID_ROWS * GRID_SIZE);
            this.ctx.stroke();
        }
        for (let i = 0; i <= GRID_ROWS; i++) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, i * GRID_SIZE);
            this.ctx.lineTo(GRID_COLS * GRID_SIZE, i * GRID_SIZE);
            this.ctx.stroke();
        }

        // Здания
        this.state.buildings.forEach(building => {
            this.drawBuilding(building);
        });

        // Превью размещаемого здания
        if (this.state.placingBuilding) {
            this.drawPlacementPreview();
        }
    }

    drawBuilding(building) {
        const type = BUILDING_TYPES[building.type];
        const x = building.x * GRID_SIZE;
        const y = building.y * GRID_SIZE;
        const width = type.width * GRID_SIZE;
        const height = type.height * GRID_SIZE;


        // Фон здания
        this.ctx.fillStyle = building === this.state.selectedBuilding 
            ? 'rgba(52, 152, 219, 0.5)' 
            : 'rgba(44, 62, 80, 0.7)';
        this.ctx.fillRect(x, y, width, height);
        
        // Рамка
        this.ctx.strokeStyle = building === this.state.selectedBuilding ? '#3498db' : '#2c3e50';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(x, y, width, height);
        
        // Иконка
        this.ctx.font = `${GRID_SIZE}px Arial`;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(type.icon, x + width / 2, y + height / 2);
        
        // Уровень
        this.ctx.font = '12px Arial';
        this.ctx.fillStyle = 'white';
        this.ctx.fillText(`Ур.${building.level}`, x + width / 2, y + height - 5);
        
        // Полоса здоровья
        const healthPercent = building.health / (type.health * building.level);
        this.ctx.fillStyle = 'rgba(231, 76, 60, 0.7)';
        this.ctx.fillRect(x + 2, y + 2, width - 4, 4);
        this.ctx.fillStyle = 'rgba(46, 204, 113, 0.9)';
        this.ctx.fillRect(x + 2, y + 2, (width - 4) * healthPercent, 4);
    }

    drawPlacementPreview() {
        this.canvas.addEventListener('mousemove', (e) => {
            if (!this.state.placingBuilding) return;
            
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = Math.floor((e.clientX - rect.left) / GRID_SIZE);
            const mouseY = Math.floor((e.clientY - rect.top) / GRID_SIZE);
            
            this.drawBase();
            
            const type = BUILDING_TYPES[this.state.placingBuilding];
            const x = mouseX * GRID_SIZE;
            const y = mouseY * GRID_SIZE;
            const width = type.width * GRID_SIZE;
            const height = type.height * GRID_SIZE;
            
            const canPlace = this.canPlaceBuilding(mouseX, mouseY, type);

            
            this.ctx.fillStyle = canPlace 
                ? 'rgba(46, 204, 113, 0.5)' 
                : 'rgba(231, 76, 60, 0.5)';
            this.ctx.fillRect(x, y, width, height);
            this.ctx.strokeStyle = canPlace ? '#2ecc71' : '#e74c3c';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(x, y, width, height);
            
            this.ctx.font = `${GRID_SIZE}px Arial`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(type.icon, x + width / 2, y + height / 2);
        });
    }

    selectBuildingForPlacement(type) {
        const buildingType = BUILDING_TYPES[type];
        if (this.state.resources.gold >= buildingType.cost) {
            this.state.placingBuilding = type;
            this.showNotification(`Выберите место для постройки: ${buildingType.name}`, 'success');
        } else {
            this.showNotification('Недостаточно золота!', 'error');
        }
    }

    canPlaceBuilding(x, y, type) {
        if (x < 0 || y < 0 || x + type.width > GRID_COLS || y + type.height > GRID_ROWS) {
            return false;
        }

        for (let building of this.state.buildings) {
            const bType = BUILDING_TYPES[building.type];
            if (x < building.x + bType.width && 
                x + type.width > building.x &&
                y < building.y + bType.height && 
                y + type.height > building.y) {
                return false;
            }
        }
        return true;
    }

    placeBuilding(x, y) {
        const type = BUILDING_TYPES[this.state.placingBuilding];
        
        if (this.canPlaceBuilding(x, y, type)) {
            if (this.state.spendResource('gold', type.cost)) {

                this.state.buildings.push({
                    type: this.state.placingBuilding,
                    x: x,
                    y: y,
                    level: 1,
                    health: type.health,
                    collected: 0
                });
                
                this.showNotification(`${type.name} построено!`, 'success');
                this.state.placingBuilding = null;
                
                document.querySelectorAll('.building-item').forEach(i => i.classList.remove('selected'));
                this.drawBase();
            }
        } else {
            this.showNotification('Невозможно построить здесь!', 'error');
        }
    }

    selectBuildingAt(x, y) {
        for (let building of this.state.buildings) {
            const type = BUILDING_TYPES[building.type];
            if (x >= building.x && x < building.x + type.width &&
                y >= building.y && y < building.y + type.height) {
                this.state.selectedBuilding = building;
                this.showBuildingModal(building);
                this.drawBase();
                return;
            }
        }
        this.state.selectedBuilding = null;
        this.drawBase();
    }

    showBuildingModal(building) {
        const type = BUILDING_TYPES[building.type];
        const modal = document.getElementById('building-modal');
        
        document.getElementById('modal-building-name').textContent = type.name;
        document.getElementById('modal-level').textContent = building.level;
        document.getElementById('modal-health').textContent = building.health;
        
        if (type.production) {
            document.getElementById('modal-production').textContent = 
                `${type.rate}/мин ${type.production === 'gold' ? '💰' : '⚗️'}`;
            document.getElementById('collect-btn').style.display = 'block';
        } else {
            document.getElementById('modal-production').textContent = '-';
            document.getElementById('collect-btn').style.display = 'none';
        }

        
        modal.style.display = 'block';
    }

    upgradeBuilding() {
        if (!this.state.selectedBuilding) return;
        
        const building = this.state.selectedBuilding;
        const type = BUILDING_TYPES[building.type];
        const upgradeCost = type.cost * building.level;
        
        if (this.state.spendResource('gold', upgradeCost)) {
            building.level++;
            building.health = type.health * building.level;
            this.showNotification(`${type.name} улучшено до уровня ${building.level}!`, 'success');
            document.getElementById('building-modal').style.display = 'none';
            this.drawBase();
        } else {
            this.showNotification('Недостаточно ресурсов!', 'error');
        }
    }

    collectResources() {
        if (!this.state.selectedBuilding) return;
        
        const building = this.state.selectedBuilding;
        const type = BUILDING_TYPES[building.type];
        
        if (type.production && building.collected > 0) {
            this.state.addResource(type.production, building.collected);
            this.showNotification(`Собрано: ${building.collected} ${type.production === 'gold' ? '💰' : '⚗️'}`, 'success');
            building.collected = 0;
            document.getElementById('building-modal').style.display = 'none';
        } else {
            this.showNotification('Нечего собирать!', 'warning');
        }
    }

    removeBuilding() {
        if (!this.state.selectedBuilding) return;
        
        const index = this.state.buildings.indexOf(this.state.selectedBuilding);
        if (index > -1) {
            this.state.buildings.splice(index, 1);
            this.showNotification('Здание удалено', 'warning');
            this.state.selectedBuilding = null;
            document.getElementById('building-modal').style.display = 'none';
            this.drawBase();
        }
    }


    startResourceProduction() {
        setInterval(() => {
            this.state.buildings.forEach(building => {
                const type = BUILDING_TYPES[building.type];
                if (type.production) {
                    const rate = type.rate * building.level / 60; // в секунду
                    building.collected = (building.collected || 0) + rate;
                    
                    // Автосбор если накоплено много
                    if (building.collected >= type.rate * 10) {
                        this.state.addResource(type.production, Math.floor(building.collected));
                        building.collected = 0;
                    }
                }
            });
        }, 1000);
    }

    trainUnit(unitType) {
        const unit = UNIT_TYPES[unitType];
        if (this.state.spendResource('elixir', unit.cost)) {
            this.state.army[unitType]++;
            this.showNotification(`${unit.name} обучен!`, 'success');
            this.updateUI();
        } else {
            this.showNotification('Недостаточно эликсира!', 'error');
        }
    }

    findOpponent() {
        const opponentLevel = Math.max(1, this.state.playerLevel + Math.floor(Math.random() * 3) - 1);
        const opponentGold = Math.floor(Math.random() * 1000) + 300;
        const opponentElixir = Math.floor(Math.random() * 800) + 200;
        
        this.currentOpponent = {
            level: opponentLevel,
            gold: opponentGold,
            elixir: opponentElixir,
            buildings: this.generateOpponentBase(opponentLevel)
        };
        
        document.getElementById('opponent-level').textContent = opponentLevel;
        document.getElementById('opponent-gold').textContent = opponentGold;
        document.getElementById('opponent-elixir').textContent = opponentElixir;
        document.getElementById('opponent-info').style.display = 'block';
    }

    generateOpponentBase(level) {
        const buildings = [
            { type: 'townhall', x: 8, y: 6, level: level, health: BUILDING_TYPES.townhall.health * level }
        ];

        
        const numDefenses = 2 + level;
        for (let i = 0; i < numDefenses; i++) {
            const defenseType = Math.random() > 0.5 ? 'cannon' : 'archertower';
            buildings.push({
                type: defenseType,
                x: 2 + Math.floor(Math.random() * 14),
                y: 2 + Math.floor(Math.random() * 10),
                level: Math.max(1, level - 1),
                health: BUILDING_TYPES[defenseType].health * level
            });
        }
        
        return buildings;
    }

    startBattle() {
        if (!this.currentOpponent) return;
        
        const totalUnits = this.state.army.barbarian + this.state.army.archer + this.state.army.giant;
        if (totalUnits === 0) {
            this.showNotification('У вас нет войск для атаки!', 'error');
            return;
        }
        
        this.battle = new Battle(this, this.currentOpponent);
        document.getElementById('battle-modal').style.display = 'block';
        this.battle.start();
    }

    showNotification(message, type = 'info') {
        const container = document.getElementById('notification-container');
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        container.appendChild(notification);
        
        setTimeout(() => {
            notification.style.opacity = '0';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
}

// ===== БОЕВАЯ СИСТЕМА =====
class Battle {
    constructor(game, opponent) {
        this.game = game;
        this.opponent = opponent;
        this.canvas = game.battleCanvas;
        this.ctx = game.battleCtx;

        
        this.units = [];
        this.buildings = JSON.parse(JSON.stringify(opponent.buildings));
        this.selectedUnitType = null;
        this.destructionPercent = 0;
        this.stars = 0;
        this.isRunning = false;
        
        this.availableUnits = {
            barbarian: game.state.army.barbarian,
            archer: game.state.army.archer,
            giant: game.state.army.giant
        };
        
        this.setupBattleControls();
    }

    setupBattleControls() {
        document.querySelectorAll('.deploy-unit').forEach(btn => {
            const unitType = btn.dataset.unit;
            btn.querySelector('span').textContent = this.availableUnits[unitType];
            
            btn.addEventListener('click', () => {
                if (this.availableUnits[unitType] > 0) {
                    document.querySelectorAll('.deploy-unit').forEach(b => b.classList.remove('selected'));
                    btn.classList.add('selected');
                    this.selectedUnitType = unitType;
                }
            });
        });

        this.canvas.addEventListener('click', (e) => {
            if (!this.selectedUnitType || this.availableUnits[this.selectedUnitType] <= 0) return;
            
            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            
            this.deployUnit(this.selectedUnitType, x, y);
        });

        document.getElementById('end-battle-btn').addEventListener('click', () => {
            this.endBattle();
        });
    }

    start() {
        this.isRunning = true;
        this.updateBattleDisplay();
        this.gameLoop();
    }


    deployUnit(unitType, x, y) {
        if (this.availableUnits[unitType] > 0) {
            const unitData = UNIT_TYPES[unitType];
            this.units.push({
                type: unitType,
                x: x,
                y: y,
                health: unitData.health,
                maxHealth: unitData.health,
                damage: unitData.damage,
                speed: unitData.speed,
                range: unitData.range,
                target: null,
                attackCooldown: 0
            });
            
            this.availableUnits[unitType]--;
            this.updateBattleDisplay();
        }
    }

    gameLoop() {
        if (!this.isRunning) return;
        
        this.update();
        this.draw();
        
        requestAnimationFrame(() => this.gameLoop());
    }

    update() {
        // Обновление юнитов
        this.units.forEach(unit => {
            if (unit.health <= 0) return;
            
            // Поиск цели
            if (!unit.target || unit.target.health <= 0) {
                unit.target = this.findNearestBuilding(unit);
            }
            
            if (unit.target) {
                const dx = unit.target.x * 35 + 50 - unit.x;
                const dy = unit.target.y * 35 + 50 - unit.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance > unit.range) {
                    // Движение к цели
                    unit.x += (dx / distance) * unit.speed;
                    unit.y += (dy / distance) * unit.speed;
                } else {
                    // Атака
                    if (unit.attackCooldown <= 0) {
                        unit.target.health -= unit.damage;
                        unit.attackCooldown = 30;
                        
                        if (unit.target.health <= 0) {
                            this.calculateDestruction();
                        }
                    }
                }
            }

            
            if (unit.attackCooldown > 0) {
                unit.attackCooldown--;
            }
        });

        // Атака защитных сооружений
        this.buildings.forEach(building => {
            if (building.health <= 0) return;
            
            const type = BUILDING_TYPES[building.type];
            if (type.damage) {
                const nearestUnit = this.findNearestUnit(building);
                if (nearestUnit) {
                    const dx = nearestUnit.x - building.x * 35 - 50;
                    const dy = nearestUnit.y - building.y * 35 - 50;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    
                    if (distance <= type.range) {
                        nearestUnit.health -= type.damage / 30;
                    }
                }
            }
        });

        // Удаление мертвых юнитов
        this.units = this.units.filter(u => u.health > 0);

        // Проверка условий победы
        if (this.buildings.every(b => b.health <= 0)) {
            this.endBattle(true);
        }
    }

    findNearestBuilding(unit) {
        let nearest = null;
        let minDist = Infinity;
        
        this.buildings.forEach(building => {
            if (building.health <= 0) return;
            
            const dx = building.x * 35 + 50 - unit.x;
            const dy = building.y * 35 + 50 - unit.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < minDist) {
                minDist = dist;
                nearest = building;
            }
        });
        
        return nearest;
    }

    findNearestUnit(building) {
        let nearest = null;
        let minDist = Infinity;

        
        this.units.forEach(unit => {
            if (unit.health <= 0) return;
            
            const dx = unit.x - building.x * 35 - 50;
            const dy = unit.y - building.y * 35 - 50;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < minDist) {
                minDist = dist;
                nearest = unit;
            }
        });
        
        return nearest;
    }

    calculateDestruction() {
        const totalBuildings = this.opponent.buildings.length;
        const destroyedBuildings = this.buildings.filter(b => b.health <= 0).length;
        this.destructionPercent = Math.floor((destroyedBuildings / totalBuildings) * 100);
        
        // Подсчет звезд
        if (this.destructionPercent >= 50 && this.stars < 1) this.stars = 1;
        if (this.destructionPercent >= 75 && this.stars < 2) this.stars = 2;
        if (this.destructionPercent >= 100 && this.stars < 3) this.stars = 3;
        
        this.updateBattleStatus();
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Здания
        this.buildings.forEach(building => {
            if (building.health <= 0) return;
            
            const type = BUILDING_TYPES[building.type];
            const x = building.x * 35;
            const y = building.y * 35;
            const size = type.width * 30;
            
            this.ctx.fillStyle = 'rgba(44, 62, 80, 0.7)';
            this.ctx.fillRect(x, y, size, size);
            this.ctx.strokeStyle = '#2c3e50';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(x, y, size, size);
            
            this.ctx.font = '30px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(type.icon, x + size / 2, y + size / 2);
            
            // Полоса здоровья
            const healthPercent = building.health / (type.health * building.level);

            this.ctx.fillStyle = '#e74c3c';
            this.ctx.fillRect(x, y - 10, size, 5);
            this.ctx.fillStyle = '#2ecc71';
            this.ctx.fillRect(x, y - 10, size * healthPercent, 5);
        });

        // Юниты
        this.units.forEach(unit => {
            if (unit.health <= 0) return;
            
            const unitData = UNIT_TYPES[unit.type];
            
            this.ctx.font = '20px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(unitData.icon, unit.x, unit.y);
            
            // Полоса здоровья юнита
            const healthPercent = unit.health / unit.maxHealth;
            this.ctx.fillStyle = '#e74c3c';
            this.ctx.fillRect(unit.x - 10, unit.y - 15, 20, 3);
            this.ctx.fillStyle = '#2ecc71';
            this.ctx.fillRect(unit.x - 10, unit.y - 15, 20 * healthPercent, 3);
        });
    }

    updateBattleDisplay() {
        document.getElementById('battle-barbarian').textContent = this.availableUnits.barbarian;
        document.getElementById('battle-archer').textContent = this.availableUnits.archer;
        document.getElementById('battle-giant').textContent = this.availableUnits.giant;
    }

    updateBattleStatus() {
        document.getElementById('destruction-percent').textContent = this.destructionPercent;
        document.getElementById('stars-earned').textContent = this.stars;
    }

    endBattle(complete = false) {
        this.isRunning = false;
        
        // Награды
        const goldReward = Math.floor(this.opponent.gold * (this.destructionPercent / 100));
        const elixirReward = Math.floor(this.opponent.elixir * (this.destructionPercent / 100));
        
        this.game.state.addResource('gold', goldReward);
        this.game.state.addResource('elixir', elixirReward);
        
        // Обнуление использованных войск
        this.game.state.army.barbarian -= (this.game.state.army.barbarian - this.availableUnits.barbarian);

        this.game.state.army.archer -= (this.game.state.army.archer - this.availableUnits.archer);
        this.game.state.army.giant -= (this.game.state.army.giant - this.availableUnits.giant);
        
        this.game.updateUI();
        
        let message = `Битва окончена! ⭐ ${this.stars}/3\n`;
        message += `Разрушено: ${this.destructionPercent}%\n`;
        message += `Награда: 💰 ${goldReward} ⚗️ ${elixirReward}`;
        
        this.game.showNotification(message, this.stars > 0 ? 'success' : 'warning');
        
        document.getElementById('battle-modal').style.display = 'none';
    }
}

// ===== ЗАПУСК ИГРЫ =====
let game;
window.addEventListener('DOMContentLoaded', () => {
    game = new Game();
});
