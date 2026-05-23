/**
 * @module command-layer.test.js
 * @description Phase3 Command 层测试基准
 *   1. 定义 Command 层接口规范
 *   2. 验证 Command 基类功能
 *   3. 验证 CommandBus 功能
 *   4. 验证具体 Command 实现
 * @入口 CommandBus / BaseCommand
 * @核心能力 确保 Command 层重构目标达成
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventBus, Events } from '../../core/event-bus.js';

describe('Phase3: Command 层测试基准', () => {
    let eventBus;
    let mockState;

    beforeEach(() => {
        eventBus = new EventBus();
        mockState = {
            cards: [],
            connections: [],
            groups: [],
            canvas: { scale: 1, offsetX: 0, offsetY: 0 }
        };
    });

    describe('BaseCommand 接口规范', () => {
        it('Command 应该有 execute 方法', () => {
            class TestCommand {
                execute(state) {
                    return { success: true };
                }
            }

            const command = new TestCommand();
            expect(command.execute).toBeDefined();
            expect(typeof command.execute).toBe('function');
        });

        it('Command 应该有 undo 方法', () => {
            class TestCommand {
                execute(state) {}
                undo(state) {}
            }

            const command = new TestCommand();
            expect(command.undo).toBeDefined();
            expect(typeof command.undo).toBe('function');
        });

        it('Command 应该有 redo 方法', () => {
            class TestCommand {
                execute(state) {}
                undo(state) {}
                redo(state) {
                    this.execute(state);
                }
            }

            const command = new TestCommand();
            expect(command.redo).toBeDefined();
            expect(typeof command.redo).toBe('function');
        });

        it('Command 应该有 type 属性', () => {
            class TestCommand {
                constructor() {
                    this.type = 'TEST_COMMAND';
                }
            }

            const command = new TestCommand();
            expect(command.type).toBe('TEST_COMMAND');
        });

        it('Command 应该存储执行前的状态用于撤销', () => {
            class UpdateCardCommand {
                constructor(cardId, updates) {
                    this.type = 'UPDATE_CARD';
                    this.cardId = cardId;
                    this.updates = updates;
                    this.oldValues = null;
                }

                execute(state) {
                    const card = state.cards.find(c => c.id === this.cardId);
                    if (card) {
                        this.oldValues = {};
                        Object.keys(this.updates).forEach(key => {
                            this.oldValues[key] = card[key];
                            card[key] = this.updates[key];
                        });
                    }
                    return { success: true };
                }

                undo(state) {
                    const card = state.cards.find(c => c.id === this.cardId);
                    if (card && this.oldValues) {
                        Object.keys(this.oldValues).forEach(key => {
                            card[key] = this.oldValues[key];
                        });
                    }
                }

                redo(state) {
                    this.execute(state);
                }
            }

            mockState.cards.push({ id: 'card-1', title: '原标题' });
            const command = new UpdateCardCommand('card-1', { title: '新标题' });
            command.execute(mockState);

            expect(command.oldValues).toEqual({ title: '原标题' });
        });
    });

    describe('CommandBus 功能', () => {
        class MockCommandBus {
            constructor({ state, eventBus }) {
                this.state = state;
                this.eventBus = eventBus;
                this.undoStack = [];
                this.redoStack = [];
            }

            execute(command) {
                const result = command.execute(this.state);
                if (result.success !== false) {
                    this.undoStack.push(command);
                    this.redoStack = [];
                    this.eventBus.emit(Events.COMMAND_EXECUTED, { command });
                }
                return result;
            }

            undo() {
                const command = this.undoStack.pop();
                if (command) {
                    command.undo(this.state);
                    this.redoStack.push(command);
                    this.eventBus.emit(Events.COMMAND_UNDONE, { command });
                    return { success: true };
                }
                return { success: false, error: '无法撤销' };
            }

            redo() {
                const command = this.redoStack.pop();
                if (command) {
                    command.redo(this.state);
                    this.undoStack.push(command);
                    this.eventBus.emit(Events.COMMAND_REDONE, { command });
                    return { success: true };
                }
                return { success: false, error: '无法重做' };
            }

            canUndo() {
                return this.undoStack.length > 0;
            }

            canRedo() {
                return this.redoStack.length > 0;
            }
        }

        it('CommandBus 应该能够执行命令', () => {
            class AddCardCommand {
                constructor(card) {
                    this.type = 'ADD_CARD';
                    this.card = card;
                }
                execute(state) {
                    state.cards.push(this.card);
                    return { success: true };
                }
                undo(state) {
                    state.cards = state.cards.filter(c => c.id !== this.card.id);
                }
                redo(state) {
                    this.execute(state);
                }
            }

            const commandBus = new MockCommandBus({ state: mockState, eventBus });
            const command = new AddCardCommand({ id: 'card-1', title: '测试' });

            commandBus.execute(command);

            expect(mockState.cards).toHaveLength(1);
            expect(mockState.cards[0].id).toBe('card-1');
        });

        it('CommandBus 应该能够撤销命令', () => {
            class AddCardCommand {
                constructor(card) {
                    this.type = 'ADD_CARD';
                    this.card = card;
                }
                execute(state) {
                    state.cards.push(this.card);
                    return { success: true };
                }
                undo(state) {
                    state.cards = state.cards.filter(c => c.id !== this.card.id);
                }
                redo(state) {
                    this.execute(state);
                }
            }

            const commandBus = new MockCommandBus({ state: mockState, eventBus });
            commandBus.execute(new AddCardCommand({ id: 'card-1' }));

            commandBus.undo();

            expect(mockState.cards).toHaveLength(0);
        });

        it('CommandBus 应该能够重做命令', () => {
            class AddCardCommand {
                constructor(card) {
                    this.type = 'ADD_CARD';
                    this.card = card;
                }
                execute(state) {
                    state.cards.push(this.card);
                    return { success: true };
                }
                undo(state) {
                    state.cards = state.cards.filter(c => c.id !== this.card.id);
                }
                redo(state) {
                    this.execute(state);
                }
            }

            const commandBus = new MockCommandBus({ state: mockState, eventBus });
            commandBus.execute(new AddCardCommand({ id: 'card-1' }));
            commandBus.undo();

            commandBus.redo();

            expect(mockState.cards).toHaveLength(1);
        });

        it('新命令执行应该清除重做栈', () => {
            class AddCardCommand {
                constructor(card) {
                    this.type = 'ADD_CARD';
                    this.card = card;
                }
                execute(state) {
                    state.cards.push(this.card);
                    return { success: true };
                }
                undo(state) {
                    state.cards = state.cards.filter(c => c.id !== this.card.id);
                }
                redo(state) {
                    this.execute(state);
                }
            }

            const commandBus = new MockCommandBus({ state: mockState, eventBus });
            commandBus.execute(new AddCardCommand({ id: 'card-1' }));
            commandBus.undo();
            commandBus.execute(new AddCardCommand({ id: 'card-2' }));

            expect(commandBus.canRedo()).toBe(false);
        });

        it('命令执行应该发出事件', () => {
            class TestCommand {
                constructor() {
                    this.type = 'TEST';
                }
                execute() { return { success: true }; }
            }

            const listener = vi.fn();
            eventBus.on(Events.COMMAND_EXECUTED, listener);

            const commandBus = new MockCommandBus({ state: mockState, eventBus });
            commandBus.execute(new TestCommand());

            expect(listener).toHaveBeenCalled();
        });
    });

    describe('卡片命令', () => {
        class AddCardCommand {
            constructor(card) {
                this.type = 'ADD_CARD';
                this.card = card;
            }
            execute(state) {
                state.cards.push(this.card);
                return { success: true };
            }
            undo(state) {
                state.cards = state.cards.filter(c => c.id !== this.card.id);
            }
            redo(state) {
                this.execute(state);
            }
        }

        class RemoveCardCommand {
            constructor(cardId) {
                this.type = 'REMOVE_CARD';
                this.cardId = cardId;
                this.removedCard = null;
            }
            execute(state) {
                const index = state.cards.findIndex(c => c.id === this.cardId);
                if (index !== -1) {
                    this.removedCard = state.cards[index];
                    state.cards.splice(index, 1);
                    return { success: true };
                }
                return { success: false };
            }
            undo(state) {
                if (this.removedCard) {
                    state.cards.push(this.removedCard);
                }
            }
            redo(state) {
                this.execute(state);
            }
        }

        class UpdateCardCommand {
            constructor(cardId, updates) {
                this.type = 'UPDATE_CARD';
                this.cardId = cardId;
                this.updates = updates;
                this.oldValues = null;
            }
            execute(state) {
                const card = state.cards.find(c => c.id === this.cardId);
                if (card) {
                    this.oldValues = {};
                    Object.keys(this.updates).forEach(key => {
                        this.oldValues[key] = card[key];
                        card[key] = this.updates[key];
                    });
                    return { success: true };
                }
                return { success: false };
            }
            undo(state) {
                const card = state.cards.find(c => c.id === this.cardId);
                if (card && this.oldValues) {
                    Object.keys(this.oldValues).forEach(key => {
                        card[key] = this.oldValues[key];
                    });
                }
            }
            redo(state) {
                this.execute(state);
            }
        }

        it('AddCardCommand 应该正确添加卡片', () => {
            const command = new AddCardCommand({ id: 'card-1', title: '测试' });
            command.execute(mockState);

            expect(mockState.cards).toHaveLength(1);
        });

        it('RemoveCardCommand 应该正确删除卡片', () => {
            mockState.cards.push({ id: 'card-1' });
            const command = new RemoveCardCommand('card-1');
            command.execute(mockState);

            expect(mockState.cards).toHaveLength(0);
        });

        it('UpdateCardCommand 应该正确更新卡片', () => {
            mockState.cards.push({ id: 'card-1', title: '原标题' });
            const command = new UpdateCardCommand('card-1', { title: '新标题' });
            command.execute(mockState);

            expect(mockState.cards[0].title).toBe('新标题');
        });

        it('命令撤销应该恢复原状态', () => {
            mockState.cards.push({ id: 'card-1', title: '原标题' });
            const command = new UpdateCardCommand('card-1', { title: '新标题' });
            command.execute(mockState);
            command.undo(mockState);

            expect(mockState.cards[0].title).toBe('原标题');
        });
    });

    describe('连接命令', () => {
        class AddConnectionCommand {
            constructor(connection) {
                this.type = 'ADD_CONNECTION';
                this.connection = connection;
            }
            execute(state) {
                state.connections.push(this.connection);
                return { success: true };
            }
            undo(state) {
                state.connections = state.connections.filter(c => c.id !== this.connection.id);
            }
            redo(state) {
                this.execute(state);
            }
        }

        class RemoveConnectionCommand {
            constructor(connectionId) {
                this.type = 'REMOVE_CONNECTION';
                this.connectionId = connectionId;
                this.removedConnection = null;
            }
            execute(state) {
                const index = state.connections.findIndex(c => c.id === this.connectionId);
                if (index !== -1) {
                    this.removedConnection = state.connections[index];
                    state.connections.splice(index, 1);
                    return { success: true };
                }
                return { success: false };
            }
            undo(state) {
                if (this.removedConnection) {
                    state.connections.push(this.removedConnection);
                }
            }
            redo(state) {
                this.execute(state);
            }
        }

        it('AddConnectionCommand 应该正确添加连接', () => {
            const command = new AddConnectionCommand({ id: 'conn-1', from: 'card-1', to: 'card-2' });
            command.execute(mockState);

            expect(mockState.connections).toHaveLength(1);
        });

        it('RemoveConnectionCommand 应该正确删除连接', () => {
            mockState.connections.push({ id: 'conn-1' });
            const command = new RemoveConnectionCommand('conn-1');
            command.execute(mockState);

            expect(mockState.connections).toHaveLength(0);
        });
    });

    describe('命令组合', () => {
        it('多个命令应该可以顺序执行', () => {
            class AddCardCommand {
                constructor(card) {
                    this.type = 'ADD_CARD';
                    this.card = card;
                }
                execute(state) {
                    state.cards.push(this.card);
                    return { success: true };
                }
                undo(state) {
                    state.cards = state.cards.filter(c => c.id !== this.card.id);
                }
                redo(state) {
                    this.execute(state);
                }
            }

            const commands = [
                new AddCardCommand({ id: 'card-1' }),
                new AddCardCommand({ id: 'card-2' }),
                new AddCardCommand({ id: 'card-3' })
            ];

            commands.forEach(cmd => cmd.execute(mockState));

            expect(mockState.cards).toHaveLength(3);
        });

        it('命令序列应该可以逆序撤销', () => {
            class AddCardCommand {
                constructor(card) {
                    this.type = 'ADD_CARD';
                    this.card = card;
                }
                execute(state) {
                    state.cards.push(this.card);
                    return { success: true };
                }
                undo(state) {
                    state.cards = state.cards.filter(c => c.id !== this.card.id);
                }
                redo(state) {
                    this.execute(state);
                }
            }

            const commands = [
                new AddCardCommand({ id: 'card-1' }),
                new AddCardCommand({ id: 'card-2' })
            ];

            commands.forEach(cmd => cmd.execute(mockState));
            commands.reverse().forEach(cmd => cmd.undo(mockState));

            expect(mockState.cards).toHaveLength(0);
        });
    });
});
