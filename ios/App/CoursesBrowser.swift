import Foundation
import Combine
import UserNotifications
import ActivityKit
import AVFoundation

// MARK: - Modèles

struct CourseItem: Identifiable, Codable, Equatable {
    enum Category: String, Codable, CaseIterable, Hashable {
        case fresh = "Frais"
        case grocery = "Épicerie"
        case drinks = "Boissons"
        case frozen = "Surgelés"
        case hygiene = "Hygiène"
        case home = "Maison"
        case baby = "Bébé"
        case pet = "Animal"
        case other = "Autre"
    }

    enum Unit: String, Codable, CaseIterable, Hashable {
        case piece = "pièce"
        case kg = "kg"
        case gram = "g"
        case liter = "L"
        case milliliter = "ml"
        case packet = "paquet"
        case box = "boîte"
    }

    enum Priority: String, Codable, CaseIterable, Hashable {
        case normal = "Normal"
        case urgent = "Urgent"
        case low = "Pas urgent"
    }

    var id = UUID()
    var name: String
    var quantity: Int
    var unit: Unit
    var category: Category
    var priority: Priority
    var note: String
    var price: Double
    var barcode: String?
    var imageUrl: String?
    var isChecked: Bool
    var isDemo: Bool
    var scannedDuringShopping: Bool
    var createdAt: Date

    enum CodingKeys: String, CodingKey {
        case id, name, quantity, unit, category, priority, note, price
        case barcode, imageUrl, isChecked, isDemo, scannedDuringShopping, createdAt
    }

    init(
        name: String,
        quantity: Int = 1,
        unit: Unit = .piece,
        category: Category = .other,
        priority: Priority = .normal,
        note: String = "",
        price: Double = 0,
        barcode: String? = nil,
        imageUrl: String? = nil,
        isChecked: Bool = false,
        isDemo: Bool = false,
        scannedDuringShopping: Bool = false
    ) {
        self.id = UUID()
        self.name = name
        self.quantity = quantity
        self.unit = unit
        self.category = category
        self.priority = priority
        self.note = note
        self.price = price
        self.barcode = barcode
        self.imageUrl = imageUrl
        self.isChecked = isChecked
        self.isDemo = isDemo
        self.scannedDuringShopping = scannedDuringShopping
        self.createdAt = Date()
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(UUID.self, forKey: .id)
        name = try container.decode(String.self, forKey: .name)
        quantity = try container.decode(Int.self, forKey: .quantity)
        unit = try container.decode(Unit.self, forKey: .unit)
        category = try container.decode(Category.self, forKey: .category)
        priority = try container.decode(Priority.self, forKey: .priority)
        note = try container.decode(String.self, forKey: .note)
        price = try container.decode(Double.self, forKey: .price)
        barcode = try container.decodeIfPresent(String.self, forKey: .barcode)
        imageUrl = try container.decodeIfPresent(String.self, forKey: .imageUrl)
        isChecked = try container.decode(Bool.self, forKey: .isChecked)
        isDemo = try container.decode(Bool.self, forKey: .isDemo)
        scannedDuringShopping = try container.decodeIfPresent(Bool.self, forKey: .scannedDuringShopping) ?? false
        createdAt = try container.decode(Date.self, forKey: .createdAt)
    }
}

struct Planning: Codable, Equatable {
    var title: String
    var shoppingDate: Date
    var responsibleName: String
    var responsibleMemberId: UUID?
    var budget: Double

    init(
        title: String = "Liste de courses",
        shoppingDate: Date = Date().addingTimeInterval(86_400),
        responsibleName: String = "À définir",
        responsibleMemberId: UUID? = nil,
        budget: Double = 0
    ) {
        self.title = title
        self.shoppingDate = shoppingDate
        self.responsibleName = responsibleName
        self.responsibleMemberId = responsibleMemberId
        self.budget = budget
    }
}

struct FamilySettings: Codable, Equatable {
    var preferredStore: String
    var defaultBudget: Double
    var notes: String

    init(preferredStore: String = "", defaultBudget: Double = 0, notes: String = "") {
        self.preferredStore = preferredStore
        self.defaultBudget = defaultBudget
        self.notes = notes
    }
}

struct FamilyMember: Identifiable, Codable, Equatable {
    var id = UUID()
    var name: String
    var role: String
    var isGuest: Bool

    init(name: String, role: String = "Membre", isGuest: Bool = false) {
        self.id = UUID()
        self.name = name
        self.role = role
        self.isGuest = isGuest
    }
}

struct Trip: Identifiable, Codable, Equatable {
    var id = UUID()
    var title: String
    var date: Date
    var items: [CourseItem]
    var total: Double

    init(title: String, date: Date, items: [CourseItem]) {
        self.id = UUID()
        self.title = title
        self.date = date
        self.items = items
        self.total = items.reduce(0) { $0 + $1.price }
    }
}

struct StoredCourseState: Codable {
    let items: [CourseItem]
    let planning: Planning
    let familyName: String
    let members: [FamilyMember]
    let trips: [Trip]
    let recurringItems: [CourseItem]?
    let localProducts: [CourseItem]?
    let familySettings: FamilySettings?
    let isShopping: Bool
    let notificationsEnabled: Bool
    let reminderHour: Int
    let reminderMinute: Int
}

// MARK: - Stockage local

@MainActor
final class CourseStore: ObservableObject {
    @Published var items: [CourseItem] = []
    @Published var planning = Planning()
    @Published var familyName = "Ma famille"
    @Published var members: [FamilyMember] = [FamilyMember(name: "Toi", role: "Admin")]
    @Published var trips: [Trip] = []
    @Published var recurringItems: [CourseItem] = []
    @Published var localProducts: [CourseItem] = []
    @Published var familySettings = FamilySettings()
    @Published var isShopping = false
    @Published var notificationsEnabled = false
    @Published var reminderHour = 9
    @Published var reminderMinute = 0

    private let storageKey = "courses.native.state.v2"

    init() {
        load()
    }

    var checkedCount: Int { items.filter(\.isChecked).count }
    var estimatedTotal: Double { items.reduce(0) { $0 + $1.price } }
    var canModifyList: Bool { !isShopping }
    var isResponsible: Bool {
        guard let currentMember = members.first(where: { $0.role == "Admin" }) ?? members.first else { return true }
        return planning.responsibleMemberId == currentMember.id || planning.responsibleName == currentMember.name
    }

    private func load() {
        guard let data = UserDefaults.standard.data(forKey: storageKey),
              let state = try? JSONDecoder().decode(StoredCourseState.self, from: data) else { return }
        items = state.items
        planning = state.planning
        familyName = state.familyName
        members = state.members.isEmpty ? [FamilyMember(name: "Toi", role: "Admin")] : state.members
        trips = state.trips
        recurringItems = state.recurringItems ?? []
        localProducts = state.localProducts ?? []
        familySettings = state.familySettings ?? FamilySettings()
        isShopping = state.isShopping
        notificationsEnabled = state.notificationsEnabled
        reminderHour = state.reminderHour
        reminderMinute = state.reminderMinute
    }

    func save() {
        let state = StoredCourseState(
            items: items,
            planning: planning,
            familyName: familyName,
            members: members,
            trips: trips,
            recurringItems: recurringItems,
            localProducts: localProducts,
            familySettings: familySettings,
            isShopping: isShopping,
            notificationsEnabled: notificationsEnabled,
            reminderHour: reminderHour,
            reminderMinute: reminderMinute
        )
        guard let data = try? JSONEncoder().encode(state) else { return }
        UserDefaults.standard.set(data, forKey: storageKey)
    }

    func addItem(_ item: CourseItem, demo: Bool = false) {
        guard canModifyList else { return }
        var newItem = item
        newItem.isDemo = demo
        items.append(newItem)
        if !demo && (newItem.barcode ?? "").isEmpty {
            localProducts.removeAll { ($0.barcode ?? "").isEmpty && $0.name.localizedCaseInsensitiveCompare(newItem.name) == .orderedSame }
            localProducts.append(newItem)
        }
        save()
        if isShopping { LiveCourseActivityManager.update(store: self) }
    }

    func updateItem(_ item: CourseItem) {
        guard let index = items.firstIndex(where: { $0.id == item.id }) else { return }
        if isShopping {
            guard isResponsible else { return }
            var updated = items[index]
            updated.isChecked = item.isChecked
            updated.scannedDuringShopping = item.scannedDuringShopping
            if updated.barcode == nil {
                updated.barcode = item.barcode
            }
            items[index] = updated
        } else {
            items[index] = item
        }
        save()
        if isShopping { LiveCourseActivityManager.update(store: self) }
    }

    func duplicateItem(named name: String) -> CourseItem? {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        return items.first { !$0.isChecked && $0.name.caseInsensitiveCompare(trimmed) == .orderedSame }
    }

    func product(matchingBarcode code: String) -> CourseItem? {
        let normalizedCode = code.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !normalizedCode.isEmpty else { return nil }
        return (items + recurringItems + localProducts).first { item in
            item.barcode?.trimmingCharacters(in: .whitespacesAndNewlines) == normalizedCode
        }
    }

    func rememberLocalProduct(_ item: CourseItem) {
        guard let barcode = item.barcode?.trimmingCharacters(in: .whitespacesAndNewlines), !barcode.isEmpty else { return }
        var product = item
        product.barcode = barcode
        product.isChecked = false
        product.isDemo = false
        product.scannedDuringShopping = false
        if let index = localProducts.firstIndex(where: { $0.barcode == barcode }) {
            localProducts[index] = product
        } else {
            localProducts.append(product)
        }
        save()
    }

    func clearItems() {
        guard canModifyList, !isShopping else { return }
        items.removeAll()
        save()
    }

    @discardableResult
    func addScannedItem(_ item: CourseItem) -> Bool {
        guard isShopping, isResponsible else { return false }
        var scannedItem = item
        scannedItem.isChecked = true
        scannedItem.scannedDuringShopping = true
        scannedItem.isDemo = false
        if scannedItem.note.isEmpty {
            scannedItem.note = "Ajouté pendant les courses"
        }
        items.append(scannedItem)
        save()
        LiveCourseActivityManager.update(store: self)
        return true
    }

    @discardableResult
    func addQuickItem(named name: String) -> Bool {
        guard canModifyList else { return false }
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return false }
        if let index = items.firstIndex(where: {
            !$0.isChecked && $0.name.caseInsensitiveCompare(trimmed) == .orderedSame
        }) {
            items[index].quantity += 1
            save()
            if isShopping { LiveCourseActivityManager.update(store: self) }
        } else {
            addItem(CourseItem(name: trimmed))
        }
        return true
    }

    func toggle(_ item: CourseItem) {
        guard !isShopping || isResponsible, let index = items.firstIndex(where: { $0.id == item.id }) else { return }
        items[index].isChecked.toggle()
        save()
        if isShopping { LiveCourseActivityManager.update(store: self) }
    }

    func deleteItem(_ item: CourseItem) {
        guard canModifyList else { return }
        items.removeAll { $0.id == item.id }
        save()
        if isShopping { LiveCourseActivityManager.update(store: self) }
    }

    func deleteItems(at offsets: IndexSet) {
        guard canModifyList else { return }
        items.remove(atOffsets: offsets)
        save()
        if isShopping { LiveCourseActivityManager.update(store: self) }
    }

    func updatePlanning(_ newPlanning: Planning) {
        guard canModifyList else { return }
        planning = newPlanning
        save()
        if isShopping { LiveCourseActivityManager.update(store: self) }
    }

    func updateFamilyName(_ name: String) {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        familyName = trimmed
        save()
    }

    func updateFamilySettings(_ settings: FamilySettings) {
        familySettings = settings
        if familySettings.defaultBudget > 0 && planning.budget == 0 {
            planning.budget = familySettings.defaultBudget
        }
        save()
    }

    func addMember(named name: String) -> Bool {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, !members.contains(where: { $0.name.caseInsensitiveCompare(trimmed) == .orderedSame }) else { return false }
        members.append(FamilyMember(name: trimmed))
        save()
        return true
    }

    func removeMember(_ member: FamilyMember) {
        guard members.count > 1 else { return }
        members.removeAll { $0.id == member.id }
        save()
    }

    @discardableResult
    func startShopping() -> Bool {
        guard !isShopping, isResponsible else { return false }
        isShopping = true
        save()
        LiveCourseActivityManager.start(store: self)
        return true
    }

    @discardableResult
    func completeShopping() -> Bool {
        guard isShopping, isResponsible else { return false }
        let scannedItems = items.filter(\.scannedDuringShopping)
        trips.insert(Trip(title: planning.title, date: planning.shoppingDate, items: items), at: 0)
        for item in scannedItems {
            _ = addRecurring(CourseItem(
                name: item.name,
                quantity: item.quantity,
                unit: item.unit,
                category: item.category,
                priority: item.priority,
                note: item.note,
                price: item.price,
                barcode: item.barcode,
                imageUrl: item.imageUrl
            ))
        }
        items.removeAll()
        isShopping = false
        save()
        LiveCourseActivityManager.end()
        return true
    }

    @discardableResult
    func restoreTrip(_ trip: Trip) -> Int {
        guard canModifyList else { return 0 }
        var addedCount = 0
        for oldItem in trip.items {
            let alreadyPresent = items.contains {
                $0.name.caseInsensitiveCompare(oldItem.name) == .orderedSame
            }
            guard !alreadyPresent else { continue }
            addItem(CourseItem(
                name: oldItem.name,
                quantity: oldItem.quantity,
                unit: oldItem.unit,
                category: oldItem.category,
                priority: oldItem.priority,
                note: oldItem.note,
                price: oldItem.price,
                barcode: oldItem.barcode,
                imageUrl: oldItem.imageUrl
            ))
            addedCount += 1
        }
        return addedCount
    }

    @discardableResult
    func addRecurring(_ item: CourseItem) -> Bool {
        let trimmed = item.name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return false }
        if recurringItems.contains(where: {
            $0.name.caseInsensitiveCompare(trimmed) == .orderedSame ||
            (item.barcode != nil && $0.barcode == item.barcode)
        }) { return false }
        var newItem = item
        newItem.name = trimmed
        newItem.isDemo = false
        recurringItems.append(newItem)
        save()
        return true
    }

    func deleteRecurring(_ item: CourseItem) {
        recurringItems.removeAll { $0.id == item.id }
        save()
    }

    @discardableResult
    func applyRecurringItems() -> Int {
        guard canModifyList else { return 0 }
        var added = 0
        for recurring in recurringItems {
            let exists = items.contains { $0.name.caseInsensitiveCompare(recurring.name) == .orderedSame }
            guard !exists else { continue }
            addItem(CourseItem(
                name: recurring.name,
                quantity: recurring.quantity,
                unit: recurring.unit,
                category: recurring.category,
                priority: recurring.priority,
                note: recurring.note,
                price: recurring.price,
                barcode: recurring.barcode,
                imageUrl: recurring.imageUrl
            ))
            added += 1
        }
        return added
    }

    func resetForUITests() {
        items = []
        planning = Planning()
        familyName = "Ma famille"
        members = [FamilyMember(name: "Toi", role: "Admin")]
        planning.responsibleMemberId = members[0].id
        planning.responsibleName = members[0].name
        trips = []
        recurringItems = []
        localProducts = []
        familySettings = FamilySettings()
        isShopping = false
        notificationsEnabled = false
        reminderHour = 9
        reminderMinute = 0
        save()
        LiveCourseActivityManager.end()
    }

    func resetDemoProducts() {
        items.removeAll { $0.isDemo }
        save()
        if isShopping { LiveCourseActivityManager.update(store: self) }
    }

    func loadDemoProducts() {
        guard !items.contains(where: \.isDemo) else { return }
        addItem(CourseItem(name: "Lait demi-écrémé", quantity: 2, unit: .liter, category: .fresh, note: "Bio si possible", price: 3.5), demo: true)
        addItem(CourseItem(name: "Pâtes", quantity: 4, unit: .packet, category: .grocery, price: 6), demo: true)
        addItem(CourseItem(name: "Yaourts nature", quantity: 6, unit: .piece, category: .fresh, priority: .urgent, price: 4.2, isChecked: true), demo: true)
    }

    func updateNotificationSettings(enabled: Bool, hour: Int, minute: Int) {
        notificationsEnabled = enabled
        reminderHour = min(23, max(0, hour))
        reminderMinute = min(59, max(0, minute))
        save()
        NotificationsManager.shared.updateReminder(
            enabled: notificationsEnabled,
            hour: reminderHour,
            minute: reminderMinute
        )
    }
}

// MARK: - Notifications locales

final class NotificationsManager: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationsManager()
    private let reminderIdentifier = "courses-reminder"

    private override init() {
        super.init()
        UNUserNotificationCenter.current().delegate = self
    }

    func requestAuthorization() async -> Bool {
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        if [.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus) { return true }
        guard settings.authorizationStatus == .notDetermined else { return false }
        do {
            return try await center.requestAuthorization(options: [.alert, .sound, .badge])
        } catch {
            return false
        }
    }

    func updateReminder(enabled: Bool, hour: Int, minute: Int) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [reminderIdentifier])
        guard enabled else { return }
        Task {
            let settings = await center.notificationSettings()
            guard [.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus) else { return }
            let content = UNMutableNotificationContent()
            content.title = "Rappel de courses"
            content.body = "Ta liste est prête. N’oublie pas tes produits."
            content.sound = .default
            var components = DateComponents()
            components.hour = hour
            components.minute = minute
            let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: true)
            let request = UNNotificationRequest(identifier: self.reminderIdentifier, content: content, trigger: trigger)
            try? await center.add(request)
        }
    }

    func sendTestNotification() async {
        guard await requestAuthorization() else { return }
        let content = UNMutableNotificationContent()
        content.title = "Application Course"
        content.body = "Les notifications locales fonctionnent hors ligne."
        content.sound = .default
        let request = UNNotificationRequest(identifier: "courses-test", content: content, trigger: nil)
        try? await UNUserNotificationCenter.current().add(request)
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completion: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completion([.banner, .list, .sound])
    }
}

// MARK: - Scanner de codes-barres

struct BarcodeProduct: Equatable {
    let name: String
    let quantity: String
    let category: CourseItem.Category
    let note: String
    let imageUrl: String?
    let barcode: String
}

@MainActor
final class BarcodeScannerManager: ObservableObject {
    @Published var status = "Autorise la caméra ou saisis un code manuellement."
    @Published private(set) var product: BarcodeProduct?
    @Published private(set) var currentCode: String?
    @Published private(set) var isBusy = false

    let session = AVCaptureSession()
    private var captureDelegate: BarcodeCaptureDelegate?
    private var cameraPosition: AVCaptureDevice.Position = .back
    weak var store: CourseStore?

    init() {
        captureDelegate = BarcodeCaptureDelegate(manager: self)
    }

    func start() {
        guard !session.isRunning else { return }
        AVCaptureDevice.requestAccess(for: .video) { granted in
            Task { @MainActor in
                guard granted else {
                    self.status = "Accès à la caméra refusé. Tu peux saisir le code manuellement."
                    return
                }
                do {
                    try self.configureSession()
                    self.session.startRunning()
                    self.status = "Place le code-barres devant la caméra."
                } catch {
                    self.status = "Caméra indisponible. Tu peux saisir le code manuellement."
                }
            }
        }
    }

    private func configureSession() throws {
        guard session.inputs.isEmpty else { return }
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: cameraPosition) else {
            throw BarcodeScannerError.noCamera
        }
        let input = try AVCaptureDeviceInput(device: device)
        guard session.canAddInput(input) else { throw BarcodeScannerError.cannotConfigure }
        session.addInput(input)
        let output = AVCaptureMetadataOutput()
        guard session.canAddOutput(output) else { throw BarcodeScannerError.cannotConfigure }
        session.addOutput(output)
        let desired: [AVMetadataObject.ObjectType] = [.ean13, .ean8, .upce, .code128, .code39, .qr]
        output.metadataObjectTypes = desired.filter { output.availableMetadataObjectTypes.contains($0) }
        output.setMetadataObjectsDelegate(captureDelegate, queue: .main)
    }

    func stop() {
        if session.isRunning { session.stopRunning() }
    }

    func switchCamera() {
        stop()
        for input in session.inputs {
            session.removeInput(input)
        }
        cameraPosition = cameraPosition == .back ? .front : .back
        do {
            try configureSession()
            session.startRunning()
            status = cameraPosition == .back ? "Caméra arrière active." : "Caméra avant active."
        } catch {
            cameraPosition = cameraPosition == .back ? .front : .back
            status = "Cette caméra n’est pas disponible. Tu peux saisir le code manuellement."
        }
    }

    func handle(code: String) {
        guard !isBusy else { return }
        let normalizedCode = code.trimmingCharacters(in: .whitespacesAndNewlines)
        currentCode = nil
        product = nil
        guard !normalizedCode.isEmpty else {
            status = "Code-barres non reconnu. Tu peux le saisir manuellement."
            return
        }
        currentCode = normalizedCode
        isBusy = true
        status = "Recherche du produit…"
        stop()
        Task { await lookup(code: normalizedCode) }
    }

    func lookupManual(_ code: String) {
        handle(code: code)
    }

    func resetResult() {
        product = nil
        currentCode = nil
        isBusy = false
        status = "Place le code-barres devant la caméra."
        start()
    }

    private func lookup(code: String) async {
        defer { isBusy = false }
        guard let store else {
            status = "Le catalogue local n’est pas disponible. Tu peux saisir le produit manuellement."
            return
        }
        guard let item = store.product(matchingBarcode: code) else {
            status = "Produit absent du catalogue local. Tu peux l’ajouter avec son code."
            return
        }
        product = BarcodeProduct(
            name: item.name,
            quantity: "\(item.quantity)",
            category: item.category,
            note: item.note,
            imageUrl: item.imageUrl,
            barcode: code
        )
        status = "Produit trouvé dans ton catalogue local."
    }

    func inferCategory(_ name: String, _ categories: String? = nil) -> CourseItem.Category {
        let text = "\(name) \(categories ?? "")".lowercased()
        let rules: [(CourseItem.Category, [String])] = [
            (.fresh, ["lait", "yaourt", "fromage", "beurre", "oeuf", "poulet", "poisson"]),
            (.drinks, ["eau", "jus", "soda", "cafe", "the", "biere", "vin"]),
            (.grocery, ["pate", "riz", "sucre", "farine", "conserve", "huile"]),
            (.frozen, ["surgele", "glace", "pizza"]),
            (.hygiene, ["dentifrice", "savon", "shampoing", "gel", "papier"]),
            (.home, ["lessive", "essuie", "eponge", "vaisselle"]),
            (.baby, ["couche", "lingette", "biberon"]),
            (.pet, ["croquette", "patee", "litiere"])
        ]
        for (category, keywords) in rules where keywords.contains(where: { text.contains($0) }) {
            return category
        }
        return .other
    }
}

private final class BarcodeCaptureDelegate: NSObject, AVCaptureMetadataOutputObjectsDelegate {
    weak var manager: BarcodeScannerManager?

    init(manager: BarcodeScannerManager) {
        self.manager = manager
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput metadataObjects: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard let object = metadataObjects.first as? AVMetadataMachineReadableCodeObject,
              let code = object.stringValue else { return }
        Task { @MainActor in
            manager?.handle(code: code)
        }
    }
}

private enum BarcodeScannerError: Error {
    case noCamera
    case cannotConfigure
}

// MARK: - Live Activities

@MainActor
enum LiveCourseActivityManager {
    static func start(store: CourseStore) {
        let attributes = LiveCourseAttributes(familyName: store.familyName, listTitle: store.planning.title)
        let state = LiveCourseAttributes.ContentState(
            checked: store.checkedCount,
            total: store.items.count,
            isFinished: false
        )
        let content = ActivityContent(state: state, staleDate: nil)
        Task {
            _ = try? await Activity<LiveCourseAttributes>.request(
                attributes: attributes,
                content: content,
                pushType: nil
            )
        }
    }

    static func update(store: CourseStore) {
        let state = LiveCourseAttributes.ContentState(
            checked: store.checkedCount,
            total: store.items.count,
            isFinished: false
        )
        let content = ActivityContent(state: state, staleDate: nil)
        Task {
            do {
                for activity in Activity<LiveCourseAttributes>.activities {
                    try await activity.update(content)
                }
            } catch {}
        }
    }

    static func end() {
        Task {
            do {
                for activity in Activity<LiveCourseAttributes>.activities {
                    var state = activity.content.state
                    state.isFinished = true
                    try await activity.end(
                        ActivityContent(state: state, staleDate: nil),
                        dismissalPolicy: .immediate
                    )
                }
            } catch {}
        }
    }
}
