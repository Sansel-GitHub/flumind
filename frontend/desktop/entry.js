import { ServiceLocator } from '../core/service-locator.js';
import { initAPIEventListeners } from '../ui/board-sidebar.js';
import { LocalBoards } from './local-boards.js';

const boards = new LocalBoards(message => window.webkit.messageHandlers.storage.postMessage(message));
ServiceLocator.register('api', boards);
ServiceLocator.register('supabase', boards);
initAPIEventListeners();
window.flumindFlush = () => boards.prepareToClose();

// Native menu result: text copies cards, null uses normal text editing, false ignores the request.
window.flumindCopy = (commandKeyDown = false) => {
    const board = boards.board;
    const field = document.activeElement;
    if (!board?.selectedCards.size || field.matches('input,textarea') || field.isContentEditable ||
        board.presentationMode.isActive || document.getSelection()?.toString()) return null;
    return board.copySelectedCards(commandKeyDown);
};
