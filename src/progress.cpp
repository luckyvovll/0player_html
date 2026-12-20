// Included in main.cpp's anonymous namespace.
constexpr uint32_t save_magic = 0x56535030; // 0PSV
constexpr uint32_t save_version = 1;
constexpr size_t history_limit = 20;
constexpr size_t save_header = 4 * sizeof(uint32_t);
constexpr size_t board_header = 36;
constexpr size_t cell_bytes = 5;
constexpr size_t tile_bytes = 14;

std::vector<char> progress_bytes;
std::vector<char> received_progress;
uint32_t observed_revision = 0;
Vector2 observed_target = {};
float observed_zoom = 0;
bool editor_used = false;

template <typename T>
T progress_field(const char *start) {
    T value;
    memcpy(&value, start, sizeof(value));
    return value;
}

size_t maximum_save_size() {
    return save_header + original_level.size() * (2 * history_limit + 1);
}

// The shipped board supplies the fixed geometry and each tile's immutable fields.
// Validate incoming snapshots before giving them to the desktop deserializer.
bool valid_snapshot(const char *snapshot) {
    const char *base = original_level.data();
    if (memcmp(snapshot, base, 16) || memcmp(snapshot + 28, base + 28, 8))
        return false;
    const Vector2 target = progress_field<Vector2>(snapshot + 16);
    const float zoom = progress_field<float>(snapshot + 24);
    if (!std::isfinite(target.x) || !std::isfinite(target.y) ||
        !std::isfinite(zoom) || zoom <= 0 || zoom > 8)
        return false;

    const IVec size = progress_field<IVec>(base + 8);
    const size_t interior_width = size.x - 2;
    const size_t cells = interior_width * (size.y - 2);
    const char *floor = snapshot + board_header;
    const char *original_cells = base + board_header;
    for (size_t cell = 0; cell < cells; ++cell) {
        size_t offset = cell * cell_bytes;
        if (memcmp(floor + offset, original_cells + offset, 3) ||
            (floor[offset + 4] & ~floor[offset + 1]))
            return false;
    }

    std::vector<bool> occupied(cells);
    const char *tiles = floor + cells * cell_bytes;
    const char *original_tiles = original_cells + cells * cell_bytes;
    const size_t num_tiles = progress_field<uint64_t>(base + 28);
    for (size_t i = 0; i < num_tiles; ++i) {
        const char *tile = tiles + i * tile_bytes;
        const char *original = original_tiles + i * tile_bytes;
        IVec pos = progress_field<IVec>(tile + 4);
        if (tile[0] != original[0] || (tile[1] & ~original[1]) ||
            (tile[2] != 0 && tile[2] != 1) || tile[12] != original[12] ||
            pos.x < 1 || pos.y < 1 || pos.x >= size.x - 1 || pos.y >= size.y - 1)
            return false;
        size_t cell = (pos.y - 1) * interior_width + pos.x - 1;
        if (occupied[cell] || (floor[cell * cell_bytes] & 15) != FLOOR_PASSABLE)
            return false;
        occupied[cell] = true;
    }
    for (size_t i = 0; i < num_tiles; ++i) {
        const char *tile = tiles + i * tile_bytes;
        IVec pos = progress_field<IVec>(tile + 4);
        size_t cell = (pos.y - 1) * interior_width + pos.x - 1;
        if ((tile[1] & WALL_LEFT) && (pos.x <= 1 || !occupied[cell - 1]))
            return false;
        if ((tile[1] & WALL_UP) && (pos.y <= 1 || !occupied[cell - interior_width]))
            return false;
    }
    return true;
}

void clear_transient_progress() {
    world.move = {};
    world.buffered_actions.clear();
    world.history_requests.clear();
    world.dragging_tile = -1;
    world.recording_active = -1;
    world.editor.on = false;
    world.prev_hover = {-1, -1};
    editor_used = false;
}

void observe_progress() {
    observed_revision = world.progress_revision;
    observed_target = world.camera.target;
    observed_zoom = world.absolute_zoom;
}

void notify_progress() {
    if (world.editor.on)
        editor_used = true;
    if (world.move.stage != STAGE_NONE || editor_used)
        return;
    bool board_changed = world.progress_revision != observed_revision;
    if (!board_changed && world.camera.target.x == observed_target.x &&
        world.camera.target.y == observed_target.y && world.absolute_zoom == observed_zoom)
        return;
    observe_progress();
    EM_ASM({ Module.onProgressChanged(Boolean($0)); }, board_changed);
}
