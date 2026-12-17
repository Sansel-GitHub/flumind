import { ServiceLocator } from '../core/service-locator.js';
import { initAPIEventListeners } from '../ui/board-sidebar.js';
import { LocalBoards } from './local-boards.js';

const boards = new LocalBoards(message => window.webkit.messageHandlers.storage.postMessage(message));
ServiceLocator.register('api', boards);
ServiceLocator.register('supabase', boards);
initAPIEventListeners();
window.flumindFlush = () => boards.prepareToClose();

// The native Edit menu asks for plain text only on a user-initiated copy action.
window.flumindCopy = () => {
    const board = boards.board;
    const field = document.activeElement;
    if (!board?.selectedCards.size || field.matches('input,textarea') || field.isContentEditable ||
        board.presentationMode.isActive || document.getSelection()?.toString()) return null;
    board.copySelectedCards();
    return board.clipboard.map(c => [c.title, c.content].filter(Boolean).join('\n')).join('\n') || 'Flumind';
};
