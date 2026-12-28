import SwiftUI
import UIKit
import CoreImage
import AVFoundation

@main
struct CoursesApp: App {
    var body: some Scene {
        WindowGroup {
            CoursesRootView()
        }
    }
}

struct CoursesRootView: View {
    @StateObject private var store = CourseStore()

    var body: some View {
        TabView {
            CoursesPage()
                .tabItem { Label("Courses", systemImage: "cart") }
            PlanningPage()
                .tabItem { Label("Planning", systemImage: "calendar") }
            FamilyPage()
                .tabItem { Label("Famille", systemImage: "person.2") }
            HistoryPage()
                .tabItem { Label("Historique", systemImage: "clock.arrow.circlepath") }
        }
        .tint(Color(red: 0.09, green: 0.42, blue: 0.29))
        .environmentObject(store)
        .task {
            let arguments = ProcessInfo.processInfo.arguments
            if arguments.contains("-ui-test-reset") {
                store.resetForUITests()
            }
            store.resetDemoProducts()
            if arguments.contains("-demo") {
                store.loadDemoProducts()
            }
        }
    }
}

// MARK: - Courses

struct CoursesPage: View {
    @EnvironmentObject var store: CourseStore
    @State private var shared = false
    @State private var searchText = ""
    @State private var showAddSheet = false
    @State private var showShareSheet = false
    @State private var showDocumentSheet = false
    @State private var showClearConfirmation = false
    @State private var showShoppingPage = false
    @State private var showRecurringSheet = false
    @State private var showSettingsSheet = false
    @State private var showScannerSheet = false
    @State private var showFinishConfirmation = false
    @State private var showDeleteConfirmation = false
    @State private var itemToDelete: CourseItem?
    @State private var editingItem: CourseItem?


    var body: some View {
        NavigationStack {
            VStack(spacing: 14) {
                header
                TextField("Rechercher dans la liste…", text: $searchText)
                    .textFieldStyle(.roundedBorder)
                    .padding(.horizontal, 16)
                if store.isShopping { shoppingBanner }
                if visibleItems.isEmpty {
                    emptyListView
                } else {
                    List {
                        ForEach(CourseItem.Category.allCases, id: \.self) { category in
                            let categoryItems = visibleItems.filter { $0.category == category }
                            if !categoryItems.isEmpty {
                                Section(header: Text(category.rawValue)) {
                                    ForEach(categoryItems) { item in
                                        CourseItemRow(item: item, onEdit: { editingItem = item })
                                    }
                                    .onDelete { offsets in
                                        guard let index = offsets.first else { return }
                                        itemToDelete = categoryItems[index]
                                        showDeleteConfirmation = true
                                    }
                                }
                            }
                        }
                    }
                    .listStyle(.plain)
                }
            }
            .safeAreaInset(edge: .bottom) {
                if store.canModifyList || store.isResponsible {
                    Button {
                        searchText = ""
                        showScannerSheet = true
                    } label: {
                        Image(systemName: "plus")
                            .font(.system(size: 28, weight: .semibold))
                            .foregroundStyle(.white)
                            .frame(width: 64, height: 64)
                            .background(Color(red: 0.06, green: 0.42, blue: 0.29), in: Circle())
                            .shadow(color: .black.opacity(0.16), radius: 8, y: 4)
                    }
                    .accessibilityLabel("Ajouter un article")
                    .padding(.bottom, 8)
                }
            }
            .sheet(isPresented: $shared) { SharedCourses() }
            .navigationTitle("Mes courses")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { shared = true } label: { Label("Liste partagée", systemImage: "person.2.fill") }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button("Nouvel article") { showAddSheet = true }
                            .disabled(!store.canModifyList)
                        Button("Produits habituels") {
                            showRecurringSheet = true
                        }
                        Button(store.isShopping ? "Scanner en magasin" : "Scanner un produit") {
                            showScannerSheet = true
                        }
                        .disabled(store.isShopping && !store.isResponsible)
                        Divider()
                        Button("PDF et QR code") {
                            showDocumentSheet = true
                        }
                        .disabled(store.items.isEmpty)
                        Button("Imprimer la liste") {
                            printList()
                        }
                        .disabled(store.items.isEmpty)
                        Button("Partager la liste") {
                            showShareSheet = true
                        }
                        Divider()
                        Button("Vider la liste", role: .destructive) {
                            showClearConfirmation = true
                        }
                        .disabled(store.items.isEmpty || store.isShopping)
                        Button("Réglages") {
                            showSettingsSheet = true
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                    .accessibilityLabel("Options de la liste")
                }
            }
            .sheet(isPresented: $showAddSheet) {
                AddItemSheet()
                    .interactiveDismissDisabled()
            }
            .sheet(item: $editingItem) { item in
                AddItemSheet(item: item)
                    .interactiveDismissDisabled()
            }
            .alert("Supprimer le produit", isPresented: $showDeleteConfirmation) {
                Button("Annuler", role: .cancel) {
                    itemToDelete = nil
                }
                Button("Supprimer", role: .destructive) {
                    if let itemToDelete {
                        store.deleteItem(itemToDelete)
                    }
                    itemToDelete = nil
                }
            } message: {
                if let itemToDelete {
                    Text("Supprimer \(itemToDelete.name) de la liste ?")
                }
            }
            .alert("Vider la liste", isPresented: $showClearConfirmation) {
                Button("Annuler", role: .cancel) {}
                Button("Vider la liste", role: .destructive) {
                    store.clearItems()
                }
            } message: {
                Text("Les \(store.items.count) produits de la liste seront supprimés. L’historique et les produits habituels seront conservés.")
            }
            .alert("Finir les courses", isPresented: $showFinishConfirmation) {
                Button("Continuer les courses", role: .cancel) {}
                Button("Terminer", role: .destructive) {
                    store.completeShopping()
                }
            } message: {
                let remaining = store.items.filter { !$0.isChecked }
                if remaining.isEmpty {
                    Text("Tous les produits sont validés.")
                } else {
                    Text("Produits non cochés : \(remaining.map(\.name).joined(separator: ", "))")
                }
            }
            .sheet(isPresented: $showShareSheet) {
                ShareSheet(text: shareText)
            }
            .sheet(isPresented: $showDocumentSheet) {
                DocumentSheet()
            }
            .sheet(isPresented: $showShoppingPage) {
                ShoppingPage()
            }
            .sheet(isPresented: $showRecurringSheet) {
                RecurringPage()
            }
            .sheet(isPresented: $showSettingsSheet) {
                SettingsPage()
            }
            .sheet(isPresented: $showScannerSheet) {
                BarcodeScannerSheet(target: store.isShopping ? .shopping : .list)
                    .interactiveDismissDisabled()
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(store.planning.title.uppercased())
                .font(.caption.weight(.bold))
                .foregroundStyle(.white.opacity(0.72))
            Text(formatCourseDate(store.planning.shoppingDate))
                .font(.title2.bold())
                .foregroundStyle(.white)
                .multilineTextAlignment(.leading)
            Text("Responsable : \(store.planning.responsibleName)")
                .font(.subheadline)
                .foregroundStyle(.white.opacity(0.85))
            HStack {
                Label("\(store.checkedCount)/\(store.items.count) achetés", systemImage: "checkmark.circle")
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    Text(formatCourseCurrency(store.estimatedTotal))
                    Text("Budget : \(formatCourseCurrency(store.planning.budget))")
                }
            }
            .font(.caption)
            .foregroundStyle(.white.opacity(0.9))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(20)
        .background(
            LinearGradient(
                colors: [
                    Color(red: 0.07, green: 0.24, blue: 0.18),
                    Color(red: 0.11, green: 0.43, blue: 0.31)
                ],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        )
        .clipShape(RoundedRectangle(cornerRadius: 24))
        .padding(.horizontal, 16)
    }

    private var shoppingBanner: some View {
        HStack(spacing: 12) {
            Image(systemName: "waveform.path")
                .font(.title2)
                .foregroundStyle(.green)
            VStack(alignment: .leading, spacing: 2) {
                Text("Course en cours")
                    .font(.headline)
                Text("Liste verrouillée · Live Activity active")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            Button("Ouvrir") {
                showShoppingPage = true
            }
            .buttonStyle(.bordered)
            Button("Terminer", role: .destructive) {
                showFinishConfirmation = true
            }
            .buttonStyle(.bordered)
            .disabled(!store.isResponsible)
        }
        .padding(14)
        .background(Color.green.opacity(0.10))
        .clipShape(RoundedRectangle(cornerRadius: 18))
        .padding(.horizontal, 16)
    }

    private var emptyListView: some View {
        VStack(spacing: 12) {
            Image(systemName: searchText.isEmpty ? "cart" : "magnifyingglass")
                .font(.system(size: 42))
                .foregroundStyle(.secondary)
            Text(searchText.isEmpty ? "Ta liste est vide" : "Aucun résultat")
                .font(.headline)
            if searchText.isEmpty {
                Text("Touche + pour scanner ou saisir un article.")
                    .foregroundStyle(.secondary)
            } else {
                Button("Effacer la recherche") { searchText = "" }
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.systemGroupedBackground))
    }

    private var visibleItems: [CourseItem] {
        guard !searchText.isEmpty else { return store.items }
        return store.items.filter { item in
            [item.name, item.note, item.category.rawValue, item.barcode ?? ""]
                .joined(separator: " ")
                .localizedStandardContains(searchText)
        }
    }

    private var shareText: String {
        guard !store.items.isEmpty else { return "Ma liste de courses est vide." }
        let lines = store.items.map { item in
            "• \(item.name) × \(item.quantity) \(item.unit.rawValue)"
        }
        return "\(store.planning.title)\n\n\(lines.joined(separator: "\n"))"
    }

    private func printList() {
        guard !store.items.isEmpty else { return }
        let rows = store.items.map { item in
            "<div style='padding:10px 0;border-bottom:1px solid #ddd'><strong>\(escapeHtml(item.name))</strong><br><span>\(item.quantity) \(item.unit.rawValue) · \(item.category.rawValue)</span></div>"
        }.joined()
        let html = "<html><body style='font-family:Arial;padding:24px'><h1>\(escapeHtml(store.planning.title))</h1><p>\(escapeHtml(store.familyName))</p>\(rows)</body></html>"
        let controller = UIPrintInteractionController.shared
        let info = UIPrintInfo(dictionary: nil)
        info.jobName = "Liste de courses"
        info.outputType = .general
        controller.printInfo = info
        controller.printFormatter = UIMarkupTextPrintFormatter(markupText: html)
        controller.present(animated: true)
    }
}

struct CourseItemRow: View {
    @EnvironmentObject var store: CourseStore
    let item: CourseItem
    let onEdit: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Button {
                store.toggle(item)
            } label: {
                Image(systemName: item.isChecked ? "checkmark.circle.fill" : "circle")
                    .font(.title2)
                    .foregroundStyle(item.isChecked ? .green : .secondary)
            }
            .buttonStyle(.plain)
            .disabled(store.isShopping && !store.isResponsible)
            .accessibilityLabel(item.isChecked ? "Marquer comme non acheté" : "Marquer comme acheté")

            VStack(alignment: .leading, spacing: 3) {
                Text(item.name)
                    .font(.headline)
                    .strikethrough(item.isChecked)
                Text("\(item.quantity) \(item.unit.rawValue) · \(item.category.rawValue)")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                if !item.note.isEmpty {
                    Text(item.note)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            Spacer()
            if item.priority == .urgent {
                Text("Urgent")
                    .font(.caption.bold())
                    .foregroundStyle(.orange)
            }
            Button {
                onEdit()
            } label: {
                Image(systemName: "pencil")
            }
            .disabled(store.isShopping)
            .accessibilityLabel("Modifier \(item.name)")
        }
        .padding(.vertical, 6)
    }
}

// MARK: - Ajout d’un article

struct AddItemSheet: View {
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject var store: CourseStore
    @State private var name: String
    @State private var quantity: Int
    @State private var unit: CourseItem.Unit
    @State private var category: CourseItem.Category
    @State private var priority: CourseItem.Priority
    @State private var note: String
    @State private var priceText: String
    @State private var showDuplicateAlert = false
    @State private var duplicateName = ""
    @State private var showPriceError = false
    private let originalItem: CourseItem?

    init(item: CourseItem? = nil) {
        _name = State(initialValue: item?.name ?? "")
        _quantity = State(initialValue: item?.quantity ?? 1)
        _unit = State(initialValue: item?.unit ?? .piece)
        _category = State(initialValue: item?.category ?? .other)
        _priority = State(initialValue: item?.priority ?? .normal)
        _note = State(initialValue: item?.note ?? "")
        _priceText = State(initialValue: item.map { $0.price == 0 ? "" : String($0.price) } ?? "")
        originalItem = item
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Produit") {
                    TextField("Nom du produit", text: $name)
                        .accessibilityIdentifier("add-item-name")
                    Stepper("Quantité : \(quantity)", value: $quantity, in: 1...99)
                        .accessibilityIdentifier("add-item-quantity")
                    Picker("Unité", selection: $unit) {
                        ForEach(CourseItem.Unit.allCases, id: \.self) { Text($0.rawValue) }
                    }
                    Picker("Priorité", selection: $priority) {
                        ForEach(CourseItem.Priority.allCases, id: \.self) { Text($0.rawValue) }
                    }
                    TextField("Note (optionnel)", text: $note, axis: .vertical)
                }
                Section("Classification et prix (optionnel)") {
                    Picker("Catégorie", selection: $category) {
                        ForEach(CourseItem.Category.allCases, id: \.self) { Text($0.rawValue) }
                    }
                    TextField("Prix (optionnel)", text: $priceText)
                        .keyboardType(.decimalPad)
                        .submitLabel(.done)
                        .accessibilityIdentifier("add-item-price")
                    Text("La catégorie est déduite du nom, mais tu peux la modifier. Laisse le prix vide si tu ne le connais pas.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .onChange(of: name) { newValue in
                if originalItem == nil {
                    category = inferredCategory(for: newValue)
                }
            }
            .alert("Produit déjà présent", isPresented: $showDuplicateAlert) {
                Button("Annuler", role: .cancel) {}
                Button("Ajouter quand même") {
                    save(allowDuplicate: true)
                }
            } message: {
                Text("\(duplicateName) est déjà dans ta liste.")
            }
            .alert("Prix invalide", isPresented: $showPriceError) {
                Button("Corriger", role: .cancel) {}
            } message: {
                Text("Utilise un nombre positif, par exemple 3,50, ou laisse le prix vide.")
            }
            .navigationTitle(originalItem == nil ? "Nouvel article" : "Modifier l’article")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuler") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(originalItem == nil ? "Ajouter" : "Enregistrer") { save() }
                        .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
    }

    private func save(allowDuplicate: Bool = false) {
        let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedName.isEmpty else { return }
        guard isPriceValid else {
            showPriceError = true
            return
        }
        if var original = originalItem {
            original.name = trimmedName
            original.quantity = quantity
            original.unit = unit
            original.category = category
            original.priority = priority
            original.note = note.trimmingCharacters(in: .whitespacesAndNewlines)
            original.price = parsedPrice
            store.updateItem(original)
            dismiss()
            return
        }

        if !allowDuplicate, let duplicate = store.duplicateItem(named: trimmedName) {
            duplicateName = duplicate.name
            showDuplicateAlert = true
            return
        }
        store.addItem(makeItem())
        dismiss()
    }

    private var isPriceValid: Bool {
        let trimmed = priceText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return true }
        guard let value = Double(trimmed.replacingOccurrences(of: ",", with: ".")) else { return false }
        return value >= 0
    }

    private var parsedPrice: Double {
        Double(priceText.replacingOccurrences(of: ",", with: ".")) ?? 0
    }

    private func inferredCategory(for name: String) -> CourseItem.Category {
        let text = name.lowercased()
        let rules: [(CourseItem.Category, [String])] = [
            (.fresh, ["lait", "yaourt", "fromage", "beurre", "oeuf", "poulet", "poisson"]),
            (.drinks, ["eau", "jus", "soda", "cafe", "thé", "biere", "vin"]),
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

    private func makeItem() -> CourseItem {
        CourseItem(
            name: name.trimmingCharacters(in: .whitespacesAndNewlines),
            quantity: quantity,
            unit: unit,
            category: category,
            priority: priority,
            note: note.trimmingCharacters(in: .whitespacesAndNewlines),
            price: parsedPrice
        )
    }
}

// MARK: - Planning

struct PlanningPage: View {
    @EnvironmentObject var store: CourseStore
    @State private var draft = Planning()
    @State private var budgetText = ""
    @State private var showBudgetError = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Liste de courses") {
                    TextField("Titre", text: $draft.title)
                    DatePicker("Date des courses", selection: $draft.shoppingDate, displayedComponents: .date)
                    Picker("Responsable", selection: $draft.responsibleMemberId) {
                        Text("À définir").tag(nil as UUID?)
                        ForEach(store.members) { member in
                            Text(member.name).tag(member.id)
                        }
                    }
                    TextField("Budget estimé (optionnel)", text: $budgetText)
                        .keyboardType(.decimalPad)
                        .submitLabel(.done)
                        .accessibilityIdentifier("planning-budget")
                }
                Section("Course en magasin") {
                    if store.isShopping {
                        Label("Course en cours", systemImage: "waveform.path")
                        Button("Terminer les courses", role: .destructive) {
                            store.completeShopping()
                        }
                        .disabled(!store.isResponsible)
                        if !store.isResponsible {
                            Text("Seul le responsable peut terminer la course.")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    } else {
                        Button("Démarrer les courses", systemImage: "play.fill") {
                            store.startShopping()
                        }
                        .disabled(!store.isResponsible)
                        if !store.isResponsible {
                            Text("Choisis toi-même comme responsable pour démarrer.")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
                Section {
                    Button("Enregistrer le planning") {
                        guard let budget = parseBudgetText(budgetText) else {
                            showBudgetError = true
                            return
                        }
                        var updated = draft
                        updated.budget = budget
                        updated.responsibleName = store.members.first { $0.id == draft.responsibleMemberId }?.name ?? "À définir"
                        store.updatePlanning(updated)
                    }
                    .disabled(store.isShopping)
                }
            }
            .navigationTitle("Planning")
            .alert("Budget invalide", isPresented: $showBudgetError) {
                Button("Corriger", role: .cancel) {}
            } message: {
                Text("Utilise un montant positif, par exemple 13,50, ou laisse le champ vide.")
            }
            .onAppear {
                draft = store.planning
                budgetText = draft.budget == 0 ? "" : String(draft.budget)
                if draft.responsibleMemberId == nil, let member = store.members.first(where: { $0.name == draft.responsibleName }) {
                    draft.responsibleMemberId = member.id
                }
            }
            .onChange(of: store.planning) { newValue in
                draft = newValue
                budgetText = newValue.budget == 0 ? "" : String(newValue.budget)
            }
        }
    }
}

// MARK: - Famille

struct FamilyPage: View {
    @EnvironmentObject var store: CourseStore
    @State private var familyName = ""
    @State private var newMember = ""
    @State private var preferredStore = ""
    @State private var defaultBudgetText = ""
    @State private var notes = ""
    @State private var showBudgetError = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Famille") {
                    TextField("Nom de la famille", text: $familyName)
                    Button("Enregistrer le nom") {
                        store.updateFamilyName(familyName)
                    }
                }
                Section("Paramètres famille") {
                    TextField("Magasin préféré", text: $preferredStore)
                    TextField("Budget par défaut (optionnel)", text: $defaultBudgetText)
                        .keyboardType(.decimalPad)
                        .submitLabel(.done)
                        .accessibilityIdentifier("family-default-budget")
                    TextField("Notes famille", text: $notes, axis: .vertical)
                    Button("Enregistrer les paramètres") {
                        guard let defaultBudget = parseBudgetText(defaultBudgetText) else {
                            showBudgetError = true
                            return
                        }
                        store.updateFamilySettings(FamilySettings(
                            preferredStore: preferredStore,
                            defaultBudget: defaultBudget,
                            notes: notes
                        ))
                    }
                }
                Section("Membres locaux") {
                    ForEach(store.members) { member in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(member.name)
                                Text(member.role)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            if store.members.count > 1 {
                                Button(role: .destructive) {
                                    store.removeMember(member)
                                } label: {
                                    Image(systemName: "minus.circle")
                                }
                                .accessibilityLabel("Supprimer \(member.name)")
                            }
                        }
                    }
                    HStack {
                        TextField("Prénom du membre", text: $newMember)
                        Button("Ajouter") {
                            if store.addMember(named: newMember) { newMember = "" }
                        }
                        .disabled(newMember.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                }
                Section {
                    Text("Les membres sont enregistrés uniquement sur cet iPhone.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Famille")
            .alert("Budget invalide", isPresented: $showBudgetError) {
                Button("Corriger", role: .cancel) {}
            } message: {
                Text("Utilise un montant positif, par exemple 13,50, ou laisse le champ vide.")
            }
            .onAppear {
                familyName = store.familyName
                preferredStore = store.familySettings.preferredStore
                defaultBudgetText = store.familySettings.defaultBudget == 0 ? "" : String(store.familySettings.defaultBudget)
                notes = store.familySettings.notes
            }
        }
    }
}

// MARK: - Produits habituels

struct RecurringPage: View {
    @EnvironmentObject var store: CourseStore
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var quantity = 1
    @State private var showScanner = false

    var body: some View {
        NavigationStack {
            List {
                Section("Nouveau produit habituel") {
                    TextField("Nom du produit", text: $name)
                    Stepper("Quantité : \(quantity)", value: $quantity, in: 1...99)
                    Button("Ajouter aux habituels") {
                        if store.addRecurring(CourseItem(name: name, quantity: quantity)) {
                            name = ""
                            quantity = 1
                        }
                    }
                    .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                Section("Produits habituels") {
                    if store.recurringItems.isEmpty {
                        Text("Aucun produit habituel pour le moment.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(store.recurringItems) { item in
                            HStack {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(item.name)
                                        .font(.headline)
                                    Text("\(item.quantity) \(item.unit.rawValue) · \(item.category.rawValue)")
                                        .font(.subheadline)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                Button(role: .destructive) {
                                    store.deleteRecurring(item)
                                } label: {
                                    Image(systemName: "trash")
                                }
                                .accessibilityLabel("Supprimer \(item.name) des habituels")
                            }
                        }
                    }
                }
                Section {
                    Button("Ajouter tous les habituels à la liste") {
                        store.applyRecurringItems()
                    }
                    .disabled(store.recurringItems.isEmpty || !store.canModifyList)
                    Text("Les produits déjà présents dans la liste ne sont pas dupliqués.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Habituels")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showScanner = true
                    } label: {
                        Image(systemName: "barcode.viewfinder")
                    }
                    .accessibilityLabel("Scanner un produit habituel")
                }
            }
            .sheet(isPresented: $showScanner) {
                BarcodeScannerSheet(target: .recurring)
                    .interactiveDismissDisabled()
            }
        }
    }
}

// MARK: - Historique

struct HistoryPage: View {
    @EnvironmentObject var store: CourseStore

    var body: some View {
        NavigationStack {
            Group {
                if store.trips.isEmpty {
                    ContentUnavailableView {
                        Label("Aucun historique", systemImage: "clock.arrow.circlepath")
                    } description: {
                        Text("Termine une course pour la retrouver ici.")
                    }
                } else {
                    List(store.trips) { trip in
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Text(trip.title)
                                    .font(.headline)
                                Spacer()
                                Text(formatCourseCurrency(trip.total))
                                    .font(.subheadline.bold())
                            }
                            Text(formatCourseDate(trip.date))
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                            Text("\(trip.items.count) articles")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            Button("Recopier dans la liste") {
                                store.restoreTrip(trip)
                            }
                            .buttonStyle(.bordered)
                        }
                        .padding(.vertical, 8)
                    }
                    .listStyle(.plain)
                }
            }
            .navigationTitle("Historique")
        }
    }
}

// MARK: - Réglages

struct SettingsPage: View {
    @EnvironmentObject var store: CourseStore
    @Environment(\.dismiss) private var dismiss
    @State private var enabled = false
    @State private var reminderDate = Date()

    var body: some View {
        NavigationStack {
            Form {
                Section("Notifications") {
                    Toggle("Rappel quotidien", isOn: $enabled)
                    DatePicker("Heure du rappel", selection: $reminderDate, displayedComponents: .hourAndMinute)
                    Button("Enregistrer les rappels") {
                        Task { await saveReminder() }
                    }
                    Button("Envoyer une notification test") {
                        Task { await NotificationsManager.shared.sendTestNotification() }
                    }
                }
                Section("Données") {
                    Button("Supprimer les produits de démo", role: .destructive) {
                        store.resetDemoProducts()
                    }
                    Text("Seuls les produits marqués comme démo sont supprimés. Tes produits personnels sont conservés.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Section("À propos") {
                    Text("Application Course fonctionne hors ligne. Les notifications locales et les Live Activities ne nécessitent pas de serveur.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Réglages")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { dismiss() }
                }
            }
            .onAppear {
                enabled = store.notificationsEnabled
                reminderDate = Calendar.current.date(
                    bySettingHour: store.reminderHour,
                    minute: store.reminderMinute,
                    second: 0,
                    of: Date()
                ) ?? Date()
            }
        }
    }

    private func saveReminder() async {
        if enabled {
            _ = await NotificationsManager.shared.requestAuthorization()
        }
        let components = Calendar.current.dateComponents([.hour, .minute], from: reminderDate)
        store.updateNotificationSettings(
            enabled: enabled,
            hour: components.hour ?? 9,
            minute: components.minute ?? 0
        )
    }
}

// MARK: - Mode magasin

struct ShoppingPage: View {
    @EnvironmentObject var store: CourseStore
    @Environment(\.dismiss) private var dismiss
    @State private var showScanner = false
    @State private var showFinishConfirmation = false

    private var remainingItems: [CourseItem] {
        store.items.filter { !$0.isChecked }
    }

    private var checkedItems: [CourseItem] {
        store.items.filter(\.isChecked)
    }

    var body: some View {
        NavigationStack {
            List {
                Section(header: Text("Restants (\(remainingItems.count))")) {
                    if remainingItems.isEmpty {
                        Text("Tous les produits sont validés.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(remainingItems) { item in
                            ShoppingItemRow(item: item)
                        }
                    }
                }
                if !checkedItems.isEmpty {
                    Section(header: Text("Déjà pris (\(checkedItems.count))")) {
                        ForEach(checkedItems) { item in
                            ShoppingItemRow(item: item)
                        }
                    }
                }
            }
            .listStyle(.plain)
            .navigationTitle(store.planning.title)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { dismiss() }
                }
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        showScanner = true
                    } label: {
                        Image(systemName: "barcode.viewfinder")
                    }
                    .disabled(!store.isResponsible)
                    .accessibilityLabel("Scanner pendant les courses")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Terminer", role: .destructive) {
                        showFinishConfirmation = true
                    }
                    .disabled(!store.isResponsible)
                }
            }
            .alert("Finir les courses", isPresented: $showFinishConfirmation) {
                Button("Continuer les courses", role: .cancel) {}
                Button("Terminer", role: .destructive) {
                    if store.completeShopping() {
                        dismiss()
                    }
                }
            } message: {
                if remainingItems.isEmpty {
                    Text("Tous les produits sont validés.")
                } else {
                    Text("Produits non cochés : \(remainingItems.map(\.name).joined(separator: ", "))")
                }
            }
            .sheet(isPresented: $showScanner) {
                BarcodeScannerSheet(target: .shopping)
                    .interactiveDismissDisabled()
            }
        }
    }
}

struct ShoppingItemRow: View {
    @EnvironmentObject var store: CourseStore
    let item: CourseItem

    var body: some View {
        HStack(spacing: 12) {
            Button {
                store.toggle(item)
            } label: {
                Image(systemName: item.isChecked ? "checkmark.circle.fill" : "circle")
                    .font(.title2)
                    .foregroundStyle(item.isChecked ? .green : .secondary)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(item.isChecked ? "Retirer \(item.name) des produits pris" : "Valider \(item.name)")

            VStack(alignment: .leading, spacing: 3) {
                Text(item.name)
                    .font(.headline)
                    .strikethrough(item.isChecked)
                Text("\(item.quantity) \(item.unit.rawValue)")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 6)
    }
}

// MARK: - Scanner

enum BarcodeScannerTarget {
    case list
    case recurring
    case shopping
}

struct BarcodeScannerSheet: View {
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject var store: CourseStore
    @StateObject private var manager = BarcodeScannerManager()
    @State private var productQuery = ""
    @State private var duplicate: CourseItem?
    @FocusState private var typing: Bool
    @State private var manualCode = ""
    @State private var customName = ""
    let target: BarcodeScannerTarget

    init(target: BarcodeScannerTarget = .list) {
        self.target = target
    }

    private var canAdd: Bool {
        switch target {
        case .list:
            return store.canModifyList
        case .recurring:
            return true
        case .shopping:
            return store.isShopping && store.isResponsible
        }
    }

    private var actionTitle: String {
        switch target {
        case .list:
            return "Ajouter à la liste"
        case .recurring:
            return "Ajouter aux habituels"
        case .shopping:
            return "Valider et ajouter"
        }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                if target == .list { productSearch }
                if !typing {
                BarcodePreview(manager: manager)
                    .frame(height: AVCaptureDevice.default(for: .video) == nil ? 0 : 190)
                    .clipShape(RoundedRectangle(cornerRadius: 20))
                Text(manager.status)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)

                if let product = manager.product {
                    VStack(alignment: .leading, spacing: 8) {
                        Image(systemName: "tag.fill")
                            .font(.title2)
                            .foregroundStyle(.green)
                        Text(product.name)
                            .font(.headline)
                        Text("\(product.quantity) · \(product.category.rawValue)")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                        if !product.note.isEmpty {
                            Text(product.note)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        Button(actionTitle) {
                            addProduct(product)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(!canAdd)
                        Button("Scanner à nouveau") {
                            manager.resetResult()
                        }
                        .buttonStyle(.bordered)
                    }
                    .padding()
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color(.secondarySystemGroupedBackground))
                    .clipShape(RoundedRectangle(cornerRadius: 18))
                } else if manager.currentCode != nil, !manager.isBusy {
                    VStack(spacing: 10) {
                        Text("Produit non trouvé")
                            .font(.headline)
                        TextField("Nom du produit", text: $customName)
                            .textFieldStyle(.roundedBorder)
                        Button("Ajouter avec ce code") {
                            addCustomProduct()
                        }
                        .buttonStyle(.bordered)
                        .disabled(customName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !canAdd)
                        Button("Scanner à nouveau") {
                            manager.resetResult()
                        }
                        .buttonStyle(.bordered)
                    }
                    .padding()
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color(.secondarySystemGroupedBackground))
                    .clipShape(RoundedRectangle(cornerRadius: 18))
                }

                Form {
                    Section("Code manuel") {
                        HStack {
                            TextField("Code-barres", text: $manualCode)
                                .submitLabel(.done)
                            Button("Rechercher") {
                                manager.lookupManual(manualCode)
                                manualCode = ""
                            }
                            .disabled(manualCode.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || manager.isBusy)
                        }
                    }
                }
            }
            }
            .navigationBarTitleDisplayMode(.inline)
            .alert("Article déjà présent", isPresented: Binding(get: { duplicate != nil }, set: { if !$0 { duplicate = nil } })) {
                Button("Annuler", role: .cancel) {}
                Button("Ajouter quand même") {
                    if let duplicate { store.addItem(duplicate); dismiss() }
                }
            }
            .onChange(of: typing) { _, active in
                if active { manager.stop() } else { manager.start() }
            }
            .navigationTitle(target == .recurring ? "Scanner un habituel" : target == .shopping ? "Scanner en magasin" : "Ajouter un article")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        manager.switchCamera()
                    } label: {
                        Image(systemName: "camera.rotate")
                    }
                    .accessibilityLabel("Inverser la caméra")
                }
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { dismiss() }
                }
            }
            .onAppear {
                manager.store = store
                manager.start()
            }
            .onDisappear { manager.stop() }
        }
    }

    private var productSearch: some View {
        VStack {
            HStack {
                TextField("Nom ou article déjà utilisé", text: $productQuery)
                    .accessibilityIdentifier("quick-add-name")
                    .focused($typing)
                    .textFieldStyle(.roundedBorder)
                    .submitLabel(.done)
                    .onSubmit { addByName() }
                if typing {
                    Button("Scanner") { typing = false }
                }
            }
            if typing {
                List {
                    if !trimmed.isEmpty {
                        Button { addByName() } label: {
                            Label("Ajouter « \(trimmed) »", systemImage: "plus.circle.fill")
                        }
                    }
                    if !suggestions.isEmpty {
                        Section("Déjà utilisés") {
                            ForEach(suggestions) { item in
                                Button { reuse(item) } label: {
                                    HStack {
                                        Text(item.name)
                                        Spacer()
                                        Text("\(item.quantity) \(item.unit.rawValue)").foregroundStyle(.secondary)
                                        Image(systemName: "plus")
                                    }
                                }
                            }
                        }
                    }
                }
                .listStyle(.plain)
            }
        }
        .padding(.horizontal)
    }

    private var trimmed: String { productQuery.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var suggestions: [CourseItem] {
        var seen = Set<String>()
        let products = store.localProducts + store.recurringItems + store.trips.flatMap { $0.items } + store.items
        return products.filter { item in
            let matches = trimmed.isEmpty || item.name.localizedStandardContains(trimmed) ||
                (item.barcode ?? "").contains(trimmed)
            return matches && seen.insert(item.barcode.flatMap { $0.isEmpty ? nil : $0 } ?? item.name.lowercased()).inserted
        }
    }

    private func addByName() {
        guard !trimmed.isEmpty else { return }
        if let match = suggestions.first(where: { $0.name.localizedCaseInsensitiveCompare(trimmed) == .orderedSame }) {
            reuse(match)
        } else if store.addQuickItem(named: trimmed) { dismiss() }
    }

    private func reuse(_ original: CourseItem) {
        var item = original
        item.id = UUID()
        item.createdAt = Date()
        item.isChecked = false
        item.scannedDuringShopping = false
        if store.duplicateItem(named: item.name) != nil { duplicate = item }
        else { store.addItem(item); dismiss() }
    }

    private func existingShoppingItem(named name: String, barcode: String) -> CourseItem? {
        store.items.first { item in
            item.barcode == barcode || item.name.caseInsensitiveCompare(name) == .orderedSame
        }
    }

    private func addProduct(_ product: BarcodeProduct) {
        if target == .shopping,
           let existing = existingShoppingItem(named: product.name, barcode: product.barcode) {
            var updated = existing
            updated.isChecked = true
            updated.scannedDuringShopping = true
            store.updateItem(updated)
            finishAdd()
            return
        }

        let item = CourseItem(
            name: product.name,
            quantity: Int(product.quantity) ?? 1,
            category: product.category,
            note: product.note,
            barcode: product.barcode,
            imageUrl: product.imageUrl
        )

        switch target {
        case .recurring:
            guard store.addRecurring(item) else {
                manager.status = "\(product.name) est déjà dans les habituels."
                return
            }
        case .shopping:
            guard store.addScannedItem(item) else {
                manager.status = "Seul le responsable peut ajouter un produit pendant les courses."
                return
            }
        case .list:
            guard store.canModifyList else { return }
            if store.items.contains(where: {
                $0.barcode == product.barcode || $0.name.caseInsensitiveCompare(product.name) == .orderedSame
            }) {
                manager.status = "\(product.name) est déjà dans la liste."
                return
            }
            store.addItem(item)
        }
        store.rememberLocalProduct(item)
        finishAdd()
    }

    private func addCustomProduct() {
        guard let code = manager.currentCode else { return }
        let trimmed = customName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        if target == .shopping,
           let existing = existingShoppingItem(named: trimmed, barcode: code) {
            var updated = existing
            updated.isChecked = true
            updated.scannedDuringShopping = true
            store.updateItem(updated)
            finishAdd()
            return
        }

        let item = CourseItem(
            name: trimmed,
            category: manager.inferCategory(trimmed),
            barcode: code
        )
        switch target {
        case .recurring:
            guard store.addRecurring(item) else {
                manager.status = "Ce produit est déjà dans les habituels."
                return
            }
        case .shopping:
            guard store.addScannedItem(item) else {
                manager.status = "Seul le responsable peut ajouter un produit pendant les courses."
                return
            }
        case .list:
            guard store.canModifyList else { return }
            if store.items.contains(where: { $0.barcode == code }) {
                manager.status = "Ce code est déjà dans ta liste."
                return
            }
            store.addItem(item)
        }
        store.rememberLocalProduct(item)
        finishAdd()
    }

    private func finishAdd() {
        if target == .shopping {
            customName = ""
            manager.resetResult()
            manager.status = "Produit validé. Scanne le produit suivant."
        } else {
            dismiss()
        }
    }
}

final class BarcodePreviewView: UIView {
    var previewLayer: AVCaptureVideoPreviewLayer?

    func attach(session: AVCaptureSession) {
        guard previewLayer == nil else { return }
        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        layer.frame = bounds
        self.layer.addSublayer(layer)
        previewLayer = layer
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        previewLayer?.frame = bounds
    }
}

struct BarcodePreview: UIViewRepresentable {
    let manager: BarcodeScannerManager

    func makeUIView(context: Context) -> BarcodePreviewView {
        let view = BarcodePreviewView()
        view.attach(session: manager.session)
        return view
    }

    func updateUIView(_ uiView: BarcodePreviewView, context: Context) {
        uiView.attach(session: manager.session)
    }
}

// MARK: - PDF et QR code

struct PDFShareItem: Identifiable {
    let url: URL
    var id: URL { url }
}

struct DocumentSheet: View {
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject var store: CourseStore
    @State private var sharedPDFItem: PDFShareItem?

    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                QRCodeView(value: qrValue)
                    .frame(width: 220, height: 220)
                Text("QR code de ta liste")
                    .font(.headline)
                Text("Tu peux aussi partager le PDF directement depuis ton iPhone.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                Button("Partager le PDF", systemImage: "square.and.arrow.up") {
                    sharePDF()
                }
                .buttonStyle(.borderedProminent)
                .disabled(store.items.isEmpty)
            }
            .padding(24)
            .navigationTitle("Liste & QR code")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Fermer") { dismiss() }
                }
            }
            .sheet(item: $sharedPDFItem) { item in
                FileShareSheet(url: item.url)
            }
        }
    }

    private var qrValue: String {
        guard !store.items.isEmpty else { return "Ma liste de courses est vide." }
        let lines = store.items.map { "• \($0.name) × \($0.quantity) \($0.unit.rawValue)" }
        return "\(store.planning.title)\n\(lines.joined(separator: "\n"))"
    }

    private func sharePDF() {
        let data = CoursePDFGenerator.makePDF(
            title: store.planning.title,
            family: store.familyName,
            items: store.items
        )
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("liste-courses.pdf")
        guard (try? data.write(to: url, options: .atomic)) != nil else { return }
        sharedPDFItem = PDFShareItem(url: url)
    }
}

struct QRCodeView: View {
    let value: String

    var body: some View {
        if let image = makeImage() {
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
        } else {
            Image(systemName: "xmark.circle")
                .font(.largeTitle)
                .foregroundStyle(.secondary)
        }
    }

    private func makeImage() -> UIImage? {
        guard let filter = CIFilter(name: "CIQRCodeGenerator") else { return nil }
        filter.setValue(Data(value.utf8), forKey: "inputMessage")
        filter.setValue("H", forKey: "inputCorrectionLevel")
        guard let output = filter.outputImage else { return nil }
        let scaled = output.transformed(by: CGAffineTransform(scaleX: 12, y: 12))
        return UIImage(ciImage: scaled)
    }
}

enum CoursePDFGenerator {
    static func makePDF(title: String, family: String, items: [CourseItem]) -> Data {
        let renderer = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595, height: 842))
        return renderer.pdfData { context in
            var y: CGFloat = 50

            func draw(_ text: String, _ font: UIFont, _ height: CGFloat) {
                let attributes: [NSAttributedString.Key: Any] = [
                    .font: font,
                    .foregroundColor: UIColor.black
                ]
                NSAttributedString(string: text, attributes: attributes).draw(
                    in: CGRect(x: 50, y: y, width: 495, height: height)
                )
                y += height + 8
            }

            context.beginPage()
            draw(title, .boldSystemFont(ofSize: 22), 30)
            draw(family, .systemFont(ofSize: 12), 20)
            y += 10
            for item in items {
                if y > 750 {
                    context.beginPage()
                    y = 50
                }
                draw("• \(item.name) × \(item.quantity) \(item.unit.rawValue)", .systemFont(ofSize: 14), 20)
                if !item.note.isEmpty {
                    draw(item.note, .italicSystemFont(ofSize: 12), 18)
                }
            }
        }
    }
}

struct FileShareSheet: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [url], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

// MARK: - Partage et formats

struct ShareSheet: UIViewControllerRepresentable {
    let text: String

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [text], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

private func parseBudgetText(_ text: String) -> Double? {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty { return 0 }
    guard let value = Double(trimmed.replacingOccurrences(of: ",", with: ".")) else { return nil }
    return value >= 0 ? value : nil
}

private func formatCourseDate(_ date: Date) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "fr_FR")
    formatter.dateStyle = .long
    return formatter.string(from: date)
}

private func formatCourseCurrency(_ value: Double) -> String {
    let formatter = NumberFormatter()
    formatter.numberStyle = .currency
    formatter.locale = Locale(identifier: "fr_FR")
    formatter.currencyCode = "EUR"
    return formatter.string(from: NSNumber(value: value)) ?? ""
}

private func escapeHtml(_ text: String) -> String {
    text
        .replacingOccurrences(of: "&", with: "&amp;")
        .replacingOccurrences(of: "<", with: "&lt;")
        .replacingOccurrences(of: ">", with: "&gt;")
        .replacingOccurrences(of: "\"", with: "&quot;")
        .replacingOccurrences(of: "'", with: "&#39;")
}

import WebKit

private struct SharedCourses: View {
    @Environment(\.dismiss) private var dismiss
    #if targetEnvironment(simulator)
    @AppStorage("familyServer") private var server = "http://localhost:3000"
    #else
    @AppStorage("familyServer") private var server = ""
    #endif
    @State private var address = ""
    @State private var configuring = false
    @State private var revision = 0

    var body: some View {
        NavigationStack {
            Group {
                if configuring || server.isEmpty {
                    Form {
                        Section("Adresse de l’application web familiale") {
                            TextField("https://", text: $address)
                                .textInputAutocapitalization(.never)
                                .keyboardType(.URL)
                                .autocorrectionDisabled()
                            Button("Se connecter") {
                                server = address
                                configuring = false
                            }.disabled(!valid)
                        }
                    }
                } else if let url = URL(string: server) {
                    FamilyWebView(url: url).id(revision)
                }
            }
            .navigationTitle("Liste partagée")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                Button("Actualiser", systemImage: "arrow.clockwise") { revision += 1 }
                Button("Serveur", systemImage: "gearshape") {
                    address = server
                    configuring.toggle()
                }
                Button("Fermer") { dismiss() }
            }
        }
    }

    private var valid: Bool {
        guard let url = URL(string: address), url.host != nil else { return false }
        return url.scheme == "https" || address == "http://localhost:3000"
    }
}

private struct FamilyWebView: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        if let file = Bundle.main.url(forResource: "iPhone", withExtension: "js"),
           let script = try? String(contentsOf: file, encoding: .utf8) {
            config.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        let view = WKWebView(frame: .zero, configuration: config)
        view.allowsBackForwardNavigationGestures = true
        view.load(URLRequest(url: url))
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
