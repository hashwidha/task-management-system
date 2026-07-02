// =========================================================================
//                   TASKFLOW APPLICATION CODE (DOM-ONLY script.js)
// =========================================================================
// This script utilizes NATIVE DOM CONCEPTS exclusively.
// - All data is stored directly in the DOM tree.
// - Complex card metadata is held in custom HTML5 attributes (`element.dataset`).
// - Reordering, moving, and deletion are handled by mutating DOM nodes directly.
// - Event listeners are bound inline during node creation.
// =========================================================================

const STORAGE_KEY = 'taskflow_boards_dom_data';

// Keep reference to the active card DOM element currently loaded in the details modal
let activeCardDOMElement = null;

// Track active filters in memory (used to show/hide card DOM nodes)
let searchQuery = "";
let selectedFilters = [];
let activeListMenuId = null;

// ==========================================
//          TEMPLATE DATA (ZERO BOARDS DEFAULT)
// ==========================================
// The user starts with a completely empty canvas to design their own boards from scratch
const defaultTemplateData = {
    theme: "light",
    activeBoardId: "",
    boards: [] // Start with zero boards as requested
};

// ==========================================
//          APPLICATION LOAD PIPELINE
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    buildDOMFromStorage();
    setupStaticEventListeners();
});


// ==========================================
//          DOM CONSTRUCTORS (NODES CREATOR)
// ==========================================

// 1. Creates Board Elements: sidebar board link item and canvas pane
function createBoardDOM(boardId, name) {
    // A. Create Sidebar list item element
    const li = document.createElement("li");
    li.dataset.boardId = boardId;

    const nameSpan = document.createElement("span");
    nameSpan.className = "board-item-name";
    nameSpan.innerHTML = `<i class="fa-solid fa-list-columns"></i> ${name}`;
    nameSpan.addEventListener("click", () => switchBoardDOM(boardId));

    // Display inline editing or deletion hover triggers
    const actionsDiv = document.createElement("div");
    actionsDiv.className = "board-item-actions";

    const editBtn = document.createElement("button");
    editBtn.className = "board-action-btn";
    editBtn.innerHTML = '<i class="fa-solid fa-pen"></i>';
    editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const currentName = nameSpan.textContent.trim();
        const newName = prompt("Rename Board:", currentName);
        if (newName && newName.trim() !== "") {
            const trimmedName = newName.trim();
            nameSpan.innerHTML = `<i class="fa-solid fa-list-columns"></i> ${trimmedName}`;
            boardCanvas.dataset.boardName = trimmedName;

            // If renaming the active board, update the header text display
            const activeLi = document.querySelector("#boards-list li.active");
            if (activeLi && activeLi.dataset.boardId === boardId) {
                document.getElementById("board-title").textContent = trimmedName;
            }
            saveAllToLocalStorage();
        }
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "board-action-btn";
    deleteBtn.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
    deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteBoardDOM(boardId);
    });

    actionsDiv.appendChild(editBtn);
    actionsDiv.appendChild(deleteBtn);
    li.appendChild(nameSpan);
    li.appendChild(actionsDiv);
    document.getElementById("boards-list").appendChild(li);

    // B. Create Board Canvas main viewport element
    const boardCanvas = document.createElement("div");
    boardCanvas.className = "board-canvas";
    boardCanvas.id = `board-canvas-${boardId}`;
    boardCanvas.dataset.boardId = boardId;
    boardCanvas.dataset.boardName = name; // Stored directly in the DOM
    boardCanvas.style.display = "none";    // Hidden until activated

    // Add inline list button column wrapper at the end of board canvas
    const addColumnWrapper = document.createElement("div");
    addColumnWrapper.className = "add-column-wrapper";

    const addColumnBtn = document.createElement("button");
    addColumnBtn.className = "add-column-btn";
    addColumnBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add List';
    addColumnBtn.addEventListener("click", () => showAddListFormDOM(addColumnWrapper, boardId));

    addColumnWrapper.appendChild(addColumnBtn);
    boardCanvas.appendChild(addColumnWrapper);

    document.getElementById("boards-container").appendChild(boardCanvas);
}

// 2. Creates List Column Elements inside target board canvas DOM node
function createColumnDOM(boardId, listId, name) {
    const boardCanvas = document.getElementById(`board-canvas-${boardId}`);
    if (!boardCanvas) return;

    const column = document.createElement("div");
    column.className = "column";
    column.dataset.listId = listId;

    // Header container (displays list name and menu triggers)
    const header = document.createElement("div");
    header.className = "column-header";

    const titleContainer = document.createElement("div");
    titleContainer.className = "column-title-container";

    const title = document.createElement("h3");
    title.textContent = name;
    // Double-click triggers inline rename
    title.addEventListener("dblclick", () => makeListTitleEditableDOM(title, column));

    const countBadge = document.createElement("span");
    countBadge.className = "card-count-badge";
    countBadge.textContent = "0";

    titleContainer.appendChild(title);
    titleContainer.appendChild(countBadge);

    // Column context options menu button wrapper
    const menuContainer = document.createElement("div");
    menuContainer.className = "column-menu-container";
    menuContainer.style.position = "relative";

    const menuBtn = document.createElement("button");
    menuBtn.className = "column-menu-btn";
    menuBtn.innerHTML = '<i class="fa-solid fa-ellipsis"></i>';
    menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleListMenuDOM(listId, menuContainer, column);
    });

    menuContainer.appendChild(menuBtn);
    header.appendChild(titleContainer);
    header.appendChild(menuContainer);
    column.appendChild(header);

    // Cards list container: houses draggable cards
    const cardsContainer = document.createElement("div");
    cardsContainer.className = "cards-container";
    cardsContainer.dataset.listId = listId;

    // Setup drag-over and drop event handlers
    setupListDragEventsDOM(cardsContainer, column);
    column.appendChild(cardsContainer);

    // Column Footer: Houses the "+ Add Card" inline form toggle button
    const addCardWrapper = document.createElement("div");
    addCardWrapper.className = "add-card-container";

    const addCardBtn = document.createElement("button");
    addCardBtn.className = "column-add-btn";
    addCardBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add Card';
    addCardBtn.addEventListener("click", () => showAddCardFormDOM(addCardWrapper, listId));

    addCardWrapper.appendChild(addCardBtn);
    column.appendChild(addCardWrapper);

    // Insert column directly before the "Add List" button column wrapper inside the canvas
    const addListWrapper = boardCanvas.querySelector(".add-column-wrapper");
    if (addListWrapper) {
        boardCanvas.insertBefore(column, addListWrapper);
    } else {
        boardCanvas.appendChild(column);
    }
}

// 3. Creates Task Card Elements and assigns metadata directly inside dataset parameters
function createCardDOM(listId, cardId, title, description, dueDate, labels, checklist, archived) {
    const cardsContainer = document.querySelector(`.cards-container[data-list-id="${listId}"]`);
    if (!cardsContainer) return;

    const cardEl = document.createElement("div");
    cardEl.className = "card";
    cardEl.draggable = true; // Essential for drag functionality
    cardEl.dataset.cardId = cardId;

    // Store rich details directly in DOM node parameters
    cardEl.dataset.description = description || "";
    cardEl.dataset.dueDate = dueDate || "";
    cardEl.dataset.labels = JSON.stringify(labels || []);
    cardEl.dataset.checklist = JSON.stringify(checklist || []);
    cardEl.dataset.archived = archived ? "true" : "false";

    // Set visibility state based on archive status
    if (archived) {
        cardEl.style.display = "none";
    }

    // Build/draw visual elements (labels list, title header, details counts, dates)
    updateCardVisualsDOM(cardEl, title);

    // Click trigger: opens modal for this card DOM element
    cardEl.addEventListener("click", () => openCardDetailsDOM(cardEl));

    // HTML5 Drag Events: starts drag overlay
    cardEl.addEventListener("dragstart", (e) => {
        cardEl.classList.add("dragging");
        e.dataTransfer.setData("text/plain", cardId);
        e.dataTransfer.setData("source-list-id", listId);
        e.dataTransfer.effectAllowed = "move";
    });

    cardEl.addEventListener("dragend", () => {
        cardEl.classList.remove("dragging");
        document.querySelectorAll(".column").forEach(c => c.classList.remove("drag-over"));
    });

    cardsContainer.appendChild(cardEl);

    // Update parent column card count badges
    const column = cardsContainer.closest(".column");
    if (column) updateCardCountBadgeDOM(column);
}

// Reads dataset values of card element to reconstruct the children elements dynamically
function updateCardVisualsDOM(cardEl, title) {
    cardEl.innerHTML = ""; // Clear existing child nodes

    const labels = JSON.parse(cardEl.dataset.labels || "[]");
    const description = cardEl.dataset.description || "";
    const dueDate = cardEl.dataset.dueDate || "";
    const checklist = JSON.parse(cardEl.dataset.checklist || "[]");

    // 1. Draw Labels badges
    if (labels.length > 0) {
        const labelsDiv = document.createElement("div");
        labelsDiv.className = "card-labels";
        labels.forEach(lbl => {
            const span = document.createElement("span");
            span.className = `label-badge label-${lbl.toLowerCase()}`;
            span.textContent = lbl;
            labelsDiv.appendChild(span);
        });
        cardEl.appendChild(labelsDiv);
    }

    // 2. Draw Title Header
    const h4 = document.createElement("h4");
    h4.textContent = title;
    cardEl.appendChild(h4);

    // 3. Draw description snippet (limited to 2 line wrap preview in CSS styling)
    if (description.trim() !== "") {
        const p = document.createElement("p");
        p.className = "card-description-preview";
        p.textContent = description;
        cardEl.appendChild(p);
    }

    // 4. Draw Footer indicators
    const footer = document.createElement("div");
    footer.className = "card-footer";

    const indicators = document.createElement("div");
    indicators.className = "card-indicators";

    // Sub-tasks checklist indicator
    if (checklist.length > 0) {
        const total = checklist.length;
        const completed = checklist.filter(c => c.done).length;
        const item = document.createElement("div");
        item.className = "indicator-item";
        item.innerHTML = `<i class="fa-regular fa-square-check"></i> ${completed}/${total}`;
        indicators.appendChild(item);
    }

    // Due Date alert badge
    if (dueDate !== "") {
        const dateBadge = document.createElement("div");
        dateBadge.className = "due-date-badge";

        const parsedDate = new Date(dueDate);
        const today = new Date("2026-07-01"); // Static reference point date

        const timeDiff = parsedDate.getTime() - today.getTime();
        const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));

        if (daysDiff < 0) {
            dateBadge.classList.add("overdue");
        } else if (daysDiff <= 2) {
            dateBadge.classList.add("due-soon");
        }

        const formatted = parsedDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        dateBadge.innerHTML = `<i class="fa-regular fa-clock"></i> ${formatted}`;
        indicators.appendChild(dateBadge);
    }

    footer.appendChild(indicators);
    cardEl.appendChild(footer);
}

// Recalculates card count badges directly from column child card nodes
function updateCardCountBadgeDOM(columnEl) {
    const badge = columnEl.querySelector(".card-count-badge");
    if (!badge) return;

    // Count nodes that are NOT archived (data-archived is false/not true)
    const cards = columnEl.querySelectorAll(".card");
    let visibleCount = 0;
    cards.forEach(card => {
        if (card.dataset.archived !== "true") {
            visibleCount++;
        }
    });
    badge.textContent = visibleCount;
}

// ==========================================
//          STATIC EVENT ATTACHMENTS
// ==========================================
function setupStaticEventListeners() {
    console.log("Static listeners loaded");
    // A. Theme Toggle click event
    document.getElementById("theme-toggle").addEventListener("click", () => {
        const isDark = document.body.classList.toggle("dark-theme");
        const themeToggleIcon = document.querySelector("#theme-toggle i");
        if (themeToggleIcon) {
            themeToggleIcon.className = isDark ? "fa-solid fa-sun" : "fa-solid fa-moon";
        }
        saveAllToLocalStorage();
    });

    // D. Empty State create first board trigger
    document.getElementById("empty-state-add-board-btn").addEventListener("click", createNewBoardDOM);

    // E. Search bar event (traverses DOM cards in active canvas to set show/hide)
    document.getElementById("search-input").addEventListener("input", (e) => {

        console.log("Searching:", e.target.value);

        searchQuery = e.target.value.toLowerCase().trim();

        filterCardsDOM();

    });

    // F. Board creations buttons
    document.getElementById("new-board-btn").addEventListener("click", createNewBoardDOM);
    document.getElementById("sidebar-add-board-btn").addEventListener("click", createNewBoardDOM);
    document.getElementById("delete-board-btn").addEventListener("click", deleteActiveBoardDOM);

    // G. Board title inline rename inputs setup
    const editBtn = document.getElementById("edit-board-title-btn");
    const saveBtn = document.getElementById("save-board-title-btn");
    const cancelBtn = document.getElementById("cancel-board-title-btn");
    const titleInput = document.getElementById("board-title-input");

    editBtn.addEventListener("click", () => {
        const activeLi = document.querySelector("#boards-list li.active");
        if (!activeLi) return;
        const activeName = activeLi.querySelector(".board-item-name").textContent.trim();
        titleInput.value = activeName;
        document.getElementById("board-title-display").style.display = "none";
        document.getElementById("board-title-edit").style.display = "flex";
        titleInput.focus();
    });

    saveBtn.addEventListener("click", saveBoardRenameDOM);
    titleInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") saveBoardRenameDOM();
        if (e.key === "Escape") cancelBoardRenameDOM();
    });
    cancelBtn.addEventListener("click", cancelBoardRenameDOM);

    // H. Filter dropdown triggers
    const filterBtn = document.getElementById("filter-btn");
    const filterDropdown = document.getElementById("filter-dropdown");
    filterBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        filterDropdown.classList.toggle("show");
    });

    // Document click to dismiss menus
    document.addEventListener("click", (e) => {
        if (filterDropdown.classList.contains("show") && !filterDropdown.contains(e.target) && e.target !== filterBtn) {
            filterDropdown.classList.remove("show");
        }

        if (activeListMenuId && !e.target.closest('.column-menu-container')) {
            closeAllListMenusDOM();
        }
    });

    // I. Filter tag checkboxes change listeners
    const filterCheckboxes = document.querySelectorAll('input[name="filter-label"]');
    filterCheckboxes.forEach(cb => {
        cb.addEventListener("change", () => {
            selectedFilters = Array.from(filterCheckboxes)
                .filter(c => c.checked)
                .map(c => c.value);
            filterCardsDOM();
        });
    });

    // Clear filters button
    document.getElementById("clear-filters-btn").addEventListener("click", () => {
        filterCheckboxes.forEach(c => c.checked = false);
        selectedFilters = [];
        filterCardsDOM();
    });

    // J. Modal view triggers
    document.getElementById("archive-toggle-btn").addEventListener("click", openArchiveModalDOM);
    document.getElementById("footer-archive-btn").addEventListener("click", openArchiveModalDOM);

    // Close overlays hooks
    document.getElementById("close-details-btn").addEventListener("click", closeActiveModalDOM);
    document.getElementById("close-archive-btn").addEventListener("click", closeActiveModalDOM);

    // Save details in card details modal
    document.getElementById("modal-save-btn").addEventListener("click", saveCardDetailsDOM);
    document.getElementById("modal-delete-btn").addEventListener("click", deleteActiveCardDOM);
    document.getElementById("modal-archive-btn").addEventListener("click", toggleArchiveActiveCardDOM);

    // Checklist add subtask trigger
    const checklistInput = document.getElementById("checklist-new-item-input");
    document.getElementById("checklist-add-item-btn").addEventListener("click", addChecklistItemDOM);
    checklistInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") addChecklistItemDOM();
    });

    // Purge archived tasks permanently button in Archive Modal
    document.getElementById("clear-archive-btn").addEventListener("click", clearAllArchivedCardsDOM);

    // Backdrop click trigger closes modals
    const overlay = document.getElementById("modal-overlay");
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) {
            closeActiveModalDOM();
        }
    });
}

// ==========================================
//          BOARD ACTIONS (DOM MANAGEMENT)
// ==========================================
// Prompts the user, constructs DOM nodes, and displays the board canvas
function createNewBoardDOM() {
    const name = prompt("Enter a name for your new Board:");
    if (!name || name.trim() === "") return;

    const boardId = `board-${Date.now()}`;
    const trimmedName = name.trim();

    // 1. Create Board nodes
    createBoardDOM(boardId, trimmedName);

    // 2. Add default lists dynamically using createColumnDOM helper
    createColumnDOM(boardId, `list-${Date.now()}-1`, "To Do 📋");
    createColumnDOM(boardId, `list-${Date.now()}-2`, "In Progress ⚙️");
    createColumnDOM(boardId, `list-${Date.now()}-3`, "Done 🎉");

    // 3. Switch view and save
    switchBoardDOM(boardId);
    saveAllToLocalStorage();
}

// Swaps active board items by toggling classes and display variables in the DOM
// If board count is 0, displays the Create Board empty state placeholder
function switchBoardDOM(boardId) {
    const boardLis = document.querySelectorAll("#boards-list li");
    const canvases = document.querySelectorAll("#boards-container .board-canvas");
    const noBoardsView = document.getElementById("no-boards-view");
    const boardTitleDisplay = document.getElementById("board-title-display");
    const deleteBoardBtn = document.getElementById("delete-board-btn");

    // Check if boards list is empty
    if (boardLis.length === 0) {
        // Toggle empty state placeholder view on canvas
        if (noBoardsView) noBoardsView.style.display = "flex";
        document.getElementById("board-title").textContent = "No Active Boards";
        if (boardTitleDisplay) boardTitleDisplay.querySelector("button").style.display = "none";
        if (deleteBoardBtn) deleteBoardBtn.style.display = "none";

        canvases.forEach(canvas => canvas.style.display = "none");
        return;
    }

    // Boards exist!
    if (noBoardsView) noBoardsView.style.display = "none";
    if (boardTitleDisplay) boardTitleDisplay.querySelector("button").style.display = "flex";
    if (deleteBoardBtn) deleteBoardBtn.style.display = "flex";

    // Set default fallback if target ID is invalid
    let targetBoardId = boardId;
    const activeExists = [...boardLis].some(li => li.dataset.boardId === boardId);
    if (!targetBoardId || !activeExists) {
        targetBoardId = boardLis[0].dataset.boardId;
    }

    // Toggle active link class in sidebar DOM
    boardLis.forEach(li => {
        if (li.dataset.boardId === targetBoardId) {
            li.classList.add("active");
        } else {
            li.classList.remove("active");
        }
    });

    // Toggle board canvases display in container DOM
    canvases.forEach(canvas => {
        if (canvas.dataset.boardId === targetBoardId) {
            canvas.style.display = "flex";
            document.getElementById("board-title").textContent = canvas.dataset.boardName || "Board";
        } else {
            canvas.style.display = "none";
        }
    });

    closeAllListMenusDOM();
    filterCardsDOM(); // Run search/filter overlays for the new active board
}

// Removes target board links and canvas panels directly from DOM tree
function deleteActiveBoardDOM() {
    const activeLi = document.querySelector("#boards-list li.active");
    if (!activeLi) return;

    const boardId = activeLi.dataset.boardId;
    const boardName = activeLi.querySelector(".board-item-name").textContent.trim();

    if (confirm(`Are you sure you want to delete board "${boardName}"? This is permanent.`)) {
        // Remove link
        activeLi.remove();
        // Remove canvas
        const canvas = document.getElementById(`board-canvas-${boardId}`);
        if (canvas) canvas.remove();

        // Switch active selection (switchBoardDOM handles the empty check automatically!)
        const remainingLi = document.querySelector("#boards-list li");
        const nextId = remainingLi ? remainingLi.dataset.boardId : "";
        switchBoardDOM(nextId);

        saveAllToLocalStorage();
    }
}

// Deletes specified board
function deleteBoardDOM(boardId) {
    const li = document.querySelector(`#boards-list li[data-board-id="${boardId}"]`);
    const boardName = li ? li.querySelector(".board-item-name").textContent.trim() : "Board";

    if (confirm(`Delete board "${boardName}"?`)) {
        const isActive = li.classList.contains("active");
        if (li) li.remove();
        const canvas = document.getElementById(`board-canvas-${boardId}`);
        if (canvas) canvas.remove();

        if (isActive) {
            const remainingLi = document.querySelector("#boards-list li");
            const nextId = remainingLi ? remainingLi.dataset.boardId : "";
            switchBoardDOM(nextId);
        } else {
            // Trigger redraw to sync layouts
            switchBoardDOM(document.querySelector("#boards-list li.active")?.dataset.boardId || "");
        }

        saveAllToLocalStorage();
    }
}

// Updates sidebar text and active board display title in DOM
function saveBoardRenameDOM() {
    const activeLi = document.querySelector("#boards-list li.active");
    if (!activeLi) return;

    const boardId = activeLi.dataset.boardId;
    const titleInput = document.getElementById("board-title-input");
    const newName = titleInput.value.trim();
    if (newName === "") return;

    // Update DOM Sidebar link text
    activeLi.querySelector(".board-item-name").innerHTML = `<i class="fa-solid fa-list-columns"></i> ${newName}`;

    // Update Canvas data attributes
    const canvas = document.getElementById(`board-canvas-${boardId}`);
    if (canvas) canvas.dataset.boardName = newName;

    // Update active text display
    document.getElementById("board-title").textContent = newName;

    cancelBoardRenameDOM();
    saveAllToLocalStorage();
}

function cancelBoardRenameDOM() {
    document.getElementById("board-title-display").style.display = "flex";
    document.getElementById("board-title-edit").style.display = "none";
}

// ==========================================
//          LIST/COLUMN OPERATIONS (DOM-ONLY)
// ==========================================
// Double-click renaming: replaces title text with an input field directly in DOM tree
function makeListTitleEditableDOM(titleElement, columnEl) {
    const currentName = titleElement.textContent;
    const input = document.createElement("input");
    input.type = "text";
    input.className = "column-rename-input";
    input.value = currentName;

    const parent = titleElement.parentElement;
    parent.replaceChild(input, titleElement);
    input.focus();
    input.select();

    const saveRename = () => {
        const val = input.value.trim();
        if (val !== "") {
            titleElement.textContent = val;
            parent.replaceChild(titleElement, input);
            saveAllToLocalStorage();
        } else {
            parent.replaceChild(titleElement, input);
        }
    };

    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") saveRename();
        if (e.key === "Escape") parent.replaceChild(titleElement, input);
    });

    input.addEventListener("blur", saveRename);
}

// Context dropdown box dynamically created and absolute positioned under list menu button
function toggleListMenuDOM(listId, container, columnEl) {
    if (activeListMenuId === listId) {
        closeAllListMenusDOM();
        return;
    }

    closeAllListMenusDOM();
    activeListMenuId = listId;

    const menu = document.createElement("div");
    menu.className = "filter-dropdown show";
    menu.style.position = "absolute";
    menu.style.top = "24px";
    menu.style.right = "0";
    menu.style.width = "180px";
    menu.style.zIndex = "95";
    menu.style.padding = "10px";

    // Evaluate list siblings position to toggle button status
    const prevSibling = columnEl.previousElementSibling;
    const nextSibling = columnEl.nextElementSibling;

    const isFirst = !prevSibling || !prevSibling.classList.contains("column");
    const isLast = !nextSibling || !nextSibling.classList.contains("column");

    // Operations: Move Left, Move Right, Archive All Cards, Delete List
    const menuItems = [
        {
            text: '<i class="fa-solid fa-arrow-left"></i> Move Left',
            disabled: isFirst,
            action: () => {
                const prev = columnEl.previousElementSibling;
                if (prev && prev.classList.contains("column")) {
                    columnEl.parentElement.insertBefore(columnEl, prev);
                    saveAllToLocalStorage();
                }
            }
        },
        {
            text: '<i class="fa-solid fa-arrow-right"></i> Move Right',
            disabled: isLast,
            action: () => {
                const next = columnEl.nextElementSibling;
                if (next && next.classList.contains("column")) {
                    // insertBefore places item before sibling, so swap requires target + nextSibling
                    columnEl.parentElement.insertBefore(columnEl, next.nextElementSibling);
                    saveAllToLocalStorage();
                }
            }
        },
        {
            text: '<i class="fa-solid fa-box-archive"></i> Archive All Cards',
            action: () => {
                const cards = columnEl.querySelectorAll(".card");
                cards.forEach(card => {
                    card.dataset.archived = "true";
                    card.style.display = "none";
                });
                updateCardCountBadgeDOM(columnEl);
                saveAllToLocalStorage();
            }
        },
        {
            text: '<i class="fa-solid fa-trash-can" style="color: #e11d48"></i> Delete List',
            action: () => {
                if (confirm(`Delete list "${columnEl.querySelector("h3").textContent}" and its tasks?`)) {
                    columnEl.remove();
                    saveAllToLocalStorage();
                }
            }
        }
    ];

    menuItems.forEach(item => {
        const btn = document.createElement("button");
        btn.className = "sidebar-footer-btn";
        btn.style.padding = "6px 8px";
        btn.style.fontSize = "13px";
        btn.innerHTML = item.text;

        if (item.disabled) {
            btn.style.opacity = "0.4";
            btn.style.cursor = "not-allowed";
        } else {
            btn.addEventListener("click", () => {
                item.action();
                closeAllListMenusDOM();
            });
        }
        menu.appendChild(btn);
    });

    container.appendChild(menu);
}

function closeAllListMenusDOM() {
    document.querySelectorAll('.column-menu-container .filter-dropdown').forEach(m => m.remove());
    activeListMenuId = null;
}

// ==========================================
//          INLINE FORM ACTIONS
// ==========================================
// Swaps static + button with input block inline
function showAddCardFormDOM(container, listId) {
    container.innerHTML = "";

    const form = document.createElement("div");
    form.className = "inline-form";

    const textarea = document.createElement("textarea");
    textarea.placeholder = "Enter card title...";
    textarea.rows = 2;

    const actions = document.createElement("div");
    actions.className = "inline-form-actions";

    const submitBtn = document.createElement("button");
    submitBtn.className = "inline-form-btn submit";
    submitBtn.textContent = "Add Card";
    submitBtn.addEventListener("click", () => {
        const val = textarea.value.trim();

        if (val !== "") {
            createCardDOM(listId, `card-${Date.now()}`, val, "", "", [], [], false);
            saveAllToLocalStorage();

            // Restore the Add Card button
            container.innerHTML = "";

            const addCardBtn = document.createElement("button");
            addCardBtn.className = "column-add-btn";
            addCardBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add Card';

            addCardBtn.addEventListener("click", () => {
                showAddCardFormDOM(container, listId);
            });

            container.appendChild(addCardBtn);
        }
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "inline-form-btn cancel";
    cancelBtn.textContent = "Cancel";
    cancelBtn.addEventListener("click", () => {

        container.innerHTML = "";

        const addCardBtn = document.createElement("button");
        addCardBtn.className = "column-add-btn";
        addCardBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add Card';

        addCardBtn.addEventListener("click", () => {
            showAddCardFormDOM(container, listId);
        });

        container.appendChild(addCardBtn);
    });

    textarea.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            const val = textarea.value.trim();
            if (val !== "") {
                createCardDOM(listId, `card-${Date.now()}`, val, "", "", [], [], false);
                saveAllToLocalStorage();
                renderBoard();
            }
        }
        if (e.key === "Escape") {
            container.innerHTML = "";

            const addCardBtn = document.createElement("button");
            addCardBtn.className = "column-add-btn";
            addCardBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add Card';

            addCardBtn.addEventListener("click", () => {
                showAddCardFormDOM(container, listId);
            });

            container.appendChild(addCardBtn);
        }
    });

    actions.appendChild(submitBtn);
    actions.appendChild(cancelBtn);
    form.appendChild(textarea);
    form.appendChild(actions);
    container.appendChild(form);

    textarea.focus();
}

// Swaps "+ Add List" button with an inline form
function showAddListFormDOM(container, boardId) {
    container.innerHTML = "";

    const form = document.createElement("div");
    form.className = "inline-form";

    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Enter list title...";
    input.style.padding = "6px";

    const actions = document.createElement("div");
    actions.className = "inline-form-actions";

    const submitBtn = document.createElement("button");
    submitBtn.className = "inline-form-btn submit";
    submitBtn.textContent = "Add List";
    submitBtn.addEventListener("click", () => {
        const val = input.value.trim();

        if (val !== "") {
            createColumnDOM(boardId, `list-${Date.now()}`, val);
            saveAllToLocalStorage();

            // Restore Add List button
            container.innerHTML = "";

            const addListBtn = document.createElement("button");
            addListBtn.className = "add-column-btn";
            addListBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add List';

            addListBtn.addEventListener("click", () => {
                showAddListFormDOM(container, boardId);
            });

            container.appendChild(addListBtn);
        }
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "inline-form-btn cancel";
    cancelBtn.textContent = "Cancel";
    cancelBtn.addEventListener("click", () => {

        container.innerHTML = "";

        const addListBtn = document.createElement("button");
        addListBtn.className = "add-column-btn";
        addListBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add List';

        addListBtn.addEventListener("click", () => {
            showAddListFormDOM(container, boardId);
        });

        container.appendChild(addListBtn);
    });

    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            const val = input.value.trim();
            if (val !== "") {
                createColumnDOM(boardId, `list-${Date.now()}`, val);
                saveAllToLocalStorage();
                renderBoard();
            }
        }
        if (e.key === "Escape") {

            container.innerHTML = "";

            const addListBtn = document.createElement("button");
            addListBtn.className = "add-column-btn";
            addListBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add List';

            addListBtn.addEventListener("click", () => {
                showAddListFormDOM(container, boardId);
            });

            container.appendChild(addListBtn);
        }
    });

    actions.appendChild(submitBtn);
    actions.appendChild(cancelBtn);
    form.appendChild(input);
    form.appendChild(actions);
    container.appendChild(form);

    input.focus();
}

// ==========================================
//          DRAG & DROP physics (DOM-ONLY)
// ==========================================
function setupListDragEventsDOM(cardsContainer, columnEl) {
    cardsContainer.addEventListener("dragover", (e) => {
        e.preventDefault();
        columnEl.classList.add("drag-over");

        const draggingEl = document.querySelector(".card.dragging");
        if (!draggingEl) return;

        // Bounding box calculations finds nearest card to insert
        const afterElement = getDragAfterElement(cardsContainer, e.clientY);
        if (afterElement == null) {
            cardsContainer.appendChild(draggingEl); // Append to bottom of list
        } else {
            cardsContainer.insertBefore(draggingEl, afterElement); // Insert before card
        }
    });

    cardsContainer.addEventListener("dragleave", () => {
        columnEl.classList.remove("drag-over");
    });

    // DOM drop triggers synchronization and card count updates
    columnEl.addEventListener("drop", (e) => {
        e.preventDefault();
        columnEl.classList.remove("drag-over");

        // Sync card count indicators across all columns
        document.querySelectorAll(".column").forEach(col => updateCardCountBadgeDOM(col));

        // Sync layout sequence to localStorage
        saveAllToLocalStorage();
    });
}

// Standard algorithm tracks y offset of child rectangles
function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll(".card:not(.dragging)")];

    return draggableElements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closest.offset) {
            return { offset: offset, element: child };
        } else {
            return closest;
        }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

// ==========================================
//          SEARCH & FILTERS ENGINE
// ==========================================
// Directly traverses DOM cards inside active board canvas and toggles styling visibility
function filterCardsDOM() {
    console.log("filter fuction called");
    const activeLi = document.querySelector("#boards-list li.active");
    if (!activeLi) return;

    const boardId = activeLi.dataset.boardId;
    const canvas = document.getElementById(`board-canvas-${boardId}`);
    if (!canvas) return;

    const cards = canvas.querySelectorAll(".card");
    cards.forEach(cardEl => {
        console.log(cardEl.querySelector("h4").textContent);
        const title = cardEl.querySelector("h4").textContent.toLowerCase();
        const desc = (cardEl.dataset.description || "").toLowerCase();
        const labels = JSON.parse(cardEl.dataset.labels || "[]");
        const archived = cardEl.dataset.archived === "true";

        // Query matches title or description
        const matchesSearch = searchQuery === "" || title.includes(searchQuery) || desc.includes(searchQuery);

        // Badge filter matches selection checkboxes
        const matchesLabels = selectedFilters.length === 0 || labels.some(l => selectedFilters.includes(l));

        if (matchesSearch && matchesLabels && !archived) {
            cardEl.style.display = "flex";
        } else {
            cardEl.style.display = "none";
        }
    });
}

// ==========================================
//          CARD DETAILS MODAL DIALOG
// ==========================================
// Reads dataset from card DOM node to populate modal inputs
function openCardDetailsDOM(cardEl) {
    activeCardDOMElement = cardEl;

    // Read attributes directly from DOM node dataset
    const title = cardEl.querySelector("h4").textContent;
    const description = cardEl.dataset.description || "";
    const dueDate = cardEl.dataset.dueDate || "";
    const labels = JSON.parse(cardEl.dataset.labels || "[]");
    const archived = cardEl.dataset.archived === "true";

    // Fill inputs
    document.getElementById("modal-card-title").value = title;
    document.getElementById("modal-card-desc").value = description;
    document.getElementById("modal-card-due").value = dueDate;

    // Check label boxes matching tags
    const labelCheckboxes = document.querySelectorAll('input[name="modal-label"]');
    labelCheckboxes.forEach(cb => {
        cb.checked = labels.includes(cb.value);
    });

    // Render Checklist
    renderChecklistDOM();

    // Toggle button texts depending on archive state
    document.getElementById("modal-archive-text").textContent = archived ? "Send to Board" : "Archive Card";

    // Open overlay
    document.getElementById("modal-overlay").classList.add("show");
    document.getElementById("card-details-modal").style.display = "flex";
    document.getElementById("archive-modal").style.display = "none";
}

// Pulls input text values and tag checklist values, merges changes back to active card, saves state
function saveCardDetailsDOM() {
    if (!activeCardDOMElement) return;

    const newTitle = document.getElementById("modal-card-title").value.trim();
    if (newTitle === "") {
        alert("Task must have a title.");
        return;
    }

    // Write parameters directly back onto DOM node dataset
    activeCardDOMElement.dataset.description = document.getElementById("modal-card-desc").value.trim();
    activeCardDOMElement.dataset.dueDate = document.getElementById("modal-card-due").value;

    // Gather checkboxes tags
    const labelCheckboxes = document.querySelectorAll('input[name="modal-label"]');
    const checkedLabels = Array.from(labelCheckboxes)
        .filter(c => c.checked)
        .map(c => c.value);

    activeCardDOMElement.dataset.labels = JSON.stringify(checkedLabels);

    // Call visuals re-draw helper
    updateCardVisualsDOM(activeCardDOMElement, newTitle);

    closeActiveModalDOM();
    saveAllToLocalStorage();
}

// Calls DOM `.remove()` on active card DOM element, cleans indicators
function deleteActiveCardDOM() {
    if (!activeCardDOMElement) return;

    if (confirm("Are you sure you want to delete this task permanently?")) {
        const column = activeCardDOMElement.closest(".column");
        activeCardDOMElement.remove(); // Direct DOM Removal

        if (column) updateCardCountBadgeDOM(column);

        closeActiveModalDOM();
        saveAllToLocalStorage();
    }
}

// Toggles card hidden classes and datasets in DOM
function toggleArchiveActiveCardDOM() {
    if (!activeCardDOMElement) return;

    const archived = activeCardDOMElement.dataset.archived === "true";
    activeCardDOMElement.dataset.archived = !archived ? "true" : "false";

    // Set visibility styles
    activeCardDOMElement.style.display = !archived ? "none" : "flex";

    // Redraw details badge counts
    const column = activeCardDOMElement.closest(".column");
    if (column) updateCardCountBadgeDOM(column);

    // Rebuild visual children elements
    const title = activeCardDOMElement.querySelector("h4").textContent;
    updateCardVisualsDOM(activeCardDOMElement, title);

    closeActiveModalDOM();
    saveAllToLocalStorage();
}

// ==========================================
//          NESTED CHECKLIST DOM ACTIONS
// ==========================================
// Builds checklist UI inline from activeCardDOMElement.dataset.checklist string
function renderChecklistDOM() {
    const listContainer = document.getElementById("modal-checklist-items");
    listContainer.innerHTML = "";

    if (!activeCardDOMElement) return;

    const checklist = JSON.parse(activeCardDOMElement.dataset.checklist || "[]");

    if (checklist.length === 0) {
        listContainer.innerHTML = '<span style="font-size: 13px; color: var(--text-muted); margin-bottom: 8px;">No checklist items yet.</span>';
        updateChecklistProgressBarDOM(0, 0);
        return;
    }

    const total = checklist.length;
    const completed = checklist.filter(c => c.done).length;
    updateChecklistProgressBarDOM(completed, total);

    checklist.forEach((item, index) => {
        const row = document.createElement("div");
        row.className = "checklist-item";

        // Done checkbox
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = item.done;
        checkbox.addEventListener("change", () => {
            // Update value
            checklist[index].done = checkbox.checked;
            activeCardDOMElement.dataset.checklist = JSON.stringify(checklist);

            // Re-render modal checklist elements
            renderChecklistDOM();

            // Re-render indicators badges on active card DOM element
            const title = activeCardDOMElement.querySelector("h4").textContent;
            updateCardVisualsDOM(activeCardDOMElement, title);

            saveAllToLocalStorage();
        });

        // Inline editable text input field
        const textInput = document.createElement("input");
        textInput.type = "text";
        textInput.className = item.done ? "checklist-item-text done" : "checklist-item-text";
        textInput.value = item.text;
        textInput.addEventListener("change", () => {
            const val = textInput.value.trim();
            if (val !== "") {
                checklist[index].text = val;
                activeCardDOMElement.dataset.checklist = JSON.stringify(checklist);
                saveAllToLocalStorage();
            } else {
                // Delete sub-task automatically if text gets cleared
                checklist.splice(index, 1);
                activeCardDOMElement.dataset.checklist = JSON.stringify(checklist);
                renderChecklistDOM();

                const title = activeCardDOMElement.querySelector("h4").textContent;
                updateCardVisualsDOM(activeCardDOMElement, title);
                saveAllToLocalStorage();
            }
        });

        // Delete subtask button
        const deleteBtn = document.createElement("button");
        deleteBtn.className = "checklist-item-delete";
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
        deleteBtn.addEventListener("click", () => {
            checklist.splice(index, 1);
            activeCardDOMElement.dataset.checklist = JSON.stringify(checklist);
            renderChecklistDOM();

            const title = activeCardDOMElement.querySelector("h4").textContent;
            updateCardVisualsDOM(activeCardDOMElement, title);
            saveAllToLocalStorage();
        });

        row.appendChild(checkbox);
        row.appendChild(textInput);
        row.appendChild(deleteBtn);
        listContainer.appendChild(row);
    });
}

function updateChecklistProgressBarDOM(completed, total) {
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    document.getElementById("checklist-progress-bar").style.width = `${pct}%`;
    document.getElementById("checklist-progress-pct").textContent = `${pct}%`;
}

// Parses string value, appends subtask object, updates dataset, saves, and re-renders
function addChecklistItemDOM() {
    if (!activeCardDOMElement) return;

    const input = document.getElementById("checklist-new-item-input");
    const val = input.value.trim();
    if (val === "") return;

    const checklist = JSON.parse(activeCardDOMElement.dataset.checklist || "[]");
    checklist.push({
        text: val,
        done: false
    });

    activeCardDOMElement.dataset.checklist = JSON.stringify(checklist);
    input.value = "";

    renderChecklistDOM();

    // Re-draw indicators counts on active card DOM element
    const title = activeCardDOMElement.querySelector("h4").textContent;
    updateCardVisualsDOM(activeCardDOMElement, title);

    saveAllToLocalStorage();
    input.focus();
}

function closeActiveModalDOM() {
    document.getElementById("modal-overlay").classList.remove("show");
    activeCardDOMElement = null;
}

// ==========================================
//          ARCHIVE VIEW OPERATIONS
// ==========================================
// Queries DOM tree to collect all card elements where dataset.archived is true
function openArchiveModalDOM() {
    document.getElementById("modal-overlay").classList.add("show");
    document.getElementById("card-details-modal").style.display = "none";
    document.getElementById("archive-modal").style.display = "flex";

    renderArchiveListDOM();
}

// Renders list rows in Archive Modal directly from card elements in DOM
function renderArchiveListDOM() {
    const listContainer = document.getElementById("archive-list-container");
    listContainer.innerHTML = "";

    // Query card nodes inside boards-container that have data-archived="true"
    const archivedCardElements = document.querySelectorAll('#boards-container .card[data-archived="true"]');

    document.getElementById("archive-count").textContent = `${archivedCardElements.length} tasks archived`;

    if (archivedCardElements.length === 0) {
        listContainer.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-box-open"></i>
                <p>Archive is empty.</p>
            </div>
        `;
        return;
    }

    archivedCardElements.forEach(cardEl => {
        const cardId = cardEl.dataset.cardId;
        const title = cardEl.querySelector("h4").textContent;
        const column = cardEl.closest(".column");
        const listName = column ? column.querySelector("h3").textContent : "Column";

        const canvas = cardEl.closest(".board-canvas");
        const boardName = canvas ? canvas.dataset.boardName : "Board";

        const row = document.createElement("div");
        row.className = "archive-item";

        // Details showing title, origin board name, origin list name
        const info = document.createElement("div");
        info.className = "archive-item-info";

        const titleSpan = document.createElement("span");
        titleSpan.className = "archive-item-title";
        titleSpan.textContent = title;

        const metaSpan = document.createElement("span");
        metaSpan.className = "archive-item-meta";
        metaSpan.textContent = `Board: ${boardName} > List: ${listName}`;

        info.appendChild(titleSpan);
        info.appendChild(metaSpan);

        // Actions: Restore, Delete permanently
        const actions = document.createElement("div");
        actions.className = "archive-item-actions";

        const restoreBtn = document.createElement("button");
        restoreBtn.className = "inline-form-btn submit";
        restoreBtn.innerHTML = '<i class="fa-solid fa-arrow-rotate-left"></i> Restore';
        restoreBtn.addEventListener("click", () => {
            // Restore: toggle attribute value and display visual inline styles
            cardEl.dataset.archived = "false";
            cardEl.style.display = "flex";

            // Rebuild visual indicators badges
            updateCardVisualsDOM(cardEl, title);

            // Update column count badge
            if (column) updateCardCountBadgeDOM(column);

            saveAllToLocalStorage();
            renderArchiveListDOM(); // Refresh list rows
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.className = "inline-form-btn cancel";
        deleteBtn.style.backgroundColor = "transparent";
        deleteBtn.style.color = "#e11d48";
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash-can"></i> Delete';
        deleteBtn.addEventListener("click", () => {
            if (confirm(`Delete "${title}" permanently?`)) {
                cardEl.remove(); // Direct DOM Removal

                if (column) updateCardCountBadgeDOM(column);

                saveAllToLocalStorage();
                renderArchiveListDOM();
            }
        });

        actions.appendChild(restoreBtn);
        actions.appendChild(deleteBtn);
        row.appendChild(info);
        row.appendChild(actions);
        listContainer.appendChild(row);
    });
}

// Calls DOM `.remove()` on all card nodes in boards-container that have data-archived="true"
function clearAllArchivedCardsDOM() {
    if (confirm("Are you sure you want to permanently delete ALL archived tasks? This action is permanent!")) {
        const archivedCardElements = document.querySelectorAll('#boards-container .card[data-archived="true"]');
        archivedCardElements.forEach(cardEl => {
            const column = cardEl.closest(".column");
            cardEl.remove(); // Direct DOM removal
            if (column) updateCardCountBadgeDOM(column);
        });

        saveAllToLocalStorage();
        renderArchiveListDOM();
    }
}

// ==========================================
//          LOCAL STORAGE ENGINE (DOM SYNC)
// ==========================================
// Scans the active DOM tree inside boards-container, serializes parameters, and updates localStorage
function saveAllToLocalStorage() {
    const boards = [];

    // Parse board canvas elements inside DOM boards-container
    const boardCanvases = document.querySelectorAll("#boards-container .board-canvas");
    boardCanvases.forEach(canvasEl => {
        const boardId = canvasEl.dataset.boardId;
        const boardName = canvasEl.dataset.boardName || "Board";

        const lists = [];
        // Parse list columns inside canvas pane in the DOM
        const columns = canvasEl.querySelectorAll(".column");
        columns.forEach(colEl => {
            const listId = colEl.dataset.listId;
            const listName = colEl.querySelector(".column-title-container h3").textContent.trim();

            const cards = [];
            // Parse individual cards inside list column container in the DOM
            const cardElements = colEl.querySelectorAll(".card");
            cardElements.forEach(cardEl => {
                const cardId = cardEl.dataset.cardId;
                const title = cardEl.querySelector("h4").textContent.trim();
                const description = cardEl.dataset.description || "";
                const dueDate = cardEl.dataset.dueDate || "";
                const labels = JSON.parse(cardEl.dataset.labels || "[]");
                const checklist = JSON.parse(cardEl.dataset.checklist || "[]");
                const archived = cardEl.dataset.archived === "true";

                cards.push({
                    id: cardId,
                    title: title,
                    description: description,
                    dueDate: dueDate,
                    labels: labels,
                    checklist: checklist,
                    archived: archived
                });
            });

            lists.push({
                id: listId,
                name: listName,
                cards: cards
            });
        });

        boards.push({
            id: boardId,
            name: boardName,
            lists: lists
        });
    });

    const activeLi = document.querySelector("#boards-list li.active");
    const activeBoardId = activeLi ? activeLi.dataset.boardId : (boards[0] ? boards[0].id : "");

    const theme = document.body.classList.contains("dark-theme") ? "dark" : "light";

    const dataToSave = {
        theme: theme,
        activeBoardId: activeBoardId,
        boards: boards
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
}

// Reads storage schema and loops inputs to trigger DOM constructor helpers
function buildDOMFromStorage() {
    const saved = localStorage.getItem(STORAGE_KEY);
    let data = null;

    if (saved) {
        try {
            data = JSON.parse(saved);
        } catch (e) {
            console.error("Failed to parse DOM storage, launching default templates", e);
        }
    }

    if (!data) {
        data = defaultTemplateData;
    }

    // A. Apply theme parameters
    if (data.theme === "dark") {
        document.body.classList.add("dark-theme");
        const themeToggleIcon = document.querySelector("#theme-toggle i");
        if (themeToggleIcon) themeToggleIcon.className = "fa-solid fa-sun";
    }

    // Clear dynamic containers
    document.getElementById("boards-list").innerHTML = "";

    // Clear canvasses inside boards-container, leaving the no-boards empty state view untouched
    const container = document.getElementById("boards-container");
    if (container) {
        container.querySelectorAll(".board-canvas").forEach(canvas => canvas.remove());
    }

    // B. Build DOM trees dynamically using DOM helper constructors
    if (data.boards && data.boards.length > 0) {
        data.boards.forEach(board => {
            createBoardDOM(board.id, board.name);

            if (board.lists) {
                board.lists.forEach(list => {
                    createColumnDOM(board.id, list.id, list.name);

                    if (list.cards) {
                        list.cards.forEach(card => {
                            createCardDOM(list.id, card.id, card.title, card.description, card.dueDate, card.labels, card.checklist, card.archived);
                        });
                    }
                });
            }
        });
    }

    // C. Activate active board selection
    const startBoardId =
        data.activeBoardId ||
        (data.boards[0] ? data.boards[0].id : "");

    switchBoardDOM(startBoardId);
}

// Redraws columns workspace header elements back to original states on inline edits cancels
function renderBoard() {
    const activeLi = document.querySelector("#boards-list li.active");
    const firstLi = document.querySelector("#boards-list li");
    const boardId = activeLi ? activeLi.dataset.boardId : (firstLi ? firstLi.dataset.boardId : "");
    switchBoardDOM(boardId);
}
