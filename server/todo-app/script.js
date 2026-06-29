document.addEventListener('DOMContentLoaded', () => {
    const todoInput = document.getElementById('todo-input');
    const addBtn = document.getElementById('add-btn');
    const todoList = document.getElementById('todo-list');
    const itemsLeft = document.getElementById('items-left');
    const clearCompletedBtn = document.getElementById('clear-completed');
    const filterBtns = document.querySelectorAll('.filter-btn');

    let todos = JSON.parse(localStorage.getItem('todos')) || [];
    let currentFilter = 'all';

    const saveTodos = () => {
        localStorage.setItem('todos', JSON.stringify(todos));
    };

    const updateUI = () => {
        todoList.innerHTML = '';
        
        const filteredTodos = todos.filter(todo => {
            if (currentFilter === 'active') return !todo.completed;
            if (currentFilter === 'completed') return todo.completed;
            return true;
        });

        filteredTodos.forEach((todo, index) => {
            const li = document.createElement('li');
            li.className = `todo-item ${todo.completed ? 'completed' : ''}`;
            
            li.innerHTML = `
                <input type="checkbox" ${todo.completed ? 'checked' : ''} data-index="${index}">
                <span>${todo.text}</span>
                <button class="delete-btn" data-index="${index}"><i class="fas fa-trash"></i></button>
            `;

            // We need to find the actual index in the original 'todos' array 
            // because filteredTodos might have different indices.
            // However, for simplicity in this implementation, I'll store the original index.
            // Let's refine the innerHTML to use the actual todo object's ID or original index.
            
            // Re-calculating the actual index in the 'todos' array
            const actualIndex = todos.indexOf(todo);
            li.querySelector('input').dataset.index = actualIndex;
            li.querySelector('.delete-btn').dataset.index = actualIndex;

            todoList.appendChild(li);
        });

        const activeCount = todos.filter(t => !t.completed).length;
        itemsLeft.textContent = `${activeCount} item${activeCount !== 1 ? 's' : ''} left`;
    };

    const addTodo = () => {
        const text = todoInput.value.trim();
        if (text === '') return;

        todos.push({
            text,
            completed: false,
            id: Date.now()
        });

        todoInput.value = '';
        saveTodos();
        updateUI();
    };

    todoList.addEventListener('click', (e) => {
        if (e.target.type === 'checkbox') {
            const index = e.target.dataset.index;
            todos[index].completed = e.target.checked;
            saveTodos();
            updateUI();
        } else if (e.target.closest('.delete-btn')) {
            const index = e.target.closest('.delete-btn').dataset.index;
            todos.splice(index, 1);
            saveTodos();
            updateUI();
        }
    });

    addBtn.addEventListener('click', addTodo);

    todoInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') addTodo();
    });

    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.filter;
            updateUI();
        });
    });

    clearCompletedBtn.addEventListener('click', () => {
        todos = todos.filter(todo => !todo.completed);
        saveTodos();
        updateUI();
    });

    updateUI();
});
