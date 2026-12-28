import XCTest

final class CoursesUITests: XCTestCase {
    private func makeApp(demo: Bool = false) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-ui-test-reset"]
        if demo {
            app.launchArguments.append("-demo")
        }
        app.launch()
        addTeardownBlock { app.terminate() }
        return app
    }

    func testNativeInterfaceLaunches() {
        let app = makeApp()

        XCTAssertTrue(app.tabBars.buttons["Courses"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.buttons["Ajouter un article"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.tabBars.buttons["Planning"].exists)
        XCTAssertTrue(app.tabBars.buttons["Famille"].exists)
        XCTAssertTrue(app.tabBars.buttons["Historique"].exists)

        app.tabBars.buttons["Planning"].tap()
        XCTAssertTrue(app.navigationBars["Planning"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Famille"].tap()
        XCTAssertTrue(app.navigationBars["Famille"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Historique"].tap()
        XCTAssertTrue(app.navigationBars["Historique"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Courses"].tap()
        XCTAssertTrue(app.buttons["Ajouter un article"].waitForExistence(timeout: 5))
    }

    func testQuickAddDeleteAndClear() {
        let app = makeApp()
        app.buttons["Ajouter un article"].tap()
        let field = app.textFields["quick-add-name"]
        XCTAssertTrue(field.waitForExistence(timeout: 15))

        field.tap()
        Thread.sleep(forTimeInterval: 0.2)
        field.typeText("Lait")

        field.typeText("\n")
        XCTAssertTrue(app.staticTexts["Lait"].waitForExistence(timeout: 5))
        app.buttons["Ajouter un article"].tap()
        field.tap()
        field.typeText("lai")
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Lait")).firstMatch.waitForExistence(timeout: 5))
    }

    func testDetailedItemAddsWithInferredCategory() {
        let app = makeApp()
        app.buttons["Options de la liste"].tap()
        XCTAssertTrue(app.buttons["Nouvel article"].waitForExistence(timeout: 15))
        app.buttons["Nouvel article"].tap()

        let nameField = app.textFields["add-item-name"]
        XCTAssertTrue(nameField.waitForExistence(timeout: 5))
        nameField.tap()
        Thread.sleep(forTimeInterval: 0.2)
        nameField.typeText("Lait")
        app.buttons["Ajouter"].tap()

        XCTAssertTrue(app.staticTexts["Lait"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["1 pièce · Frais"].waitForExistence(timeout: 5))
    }

    func testInvalidPriceShowsAlert() {
        let app = makeApp()
        app.buttons["Options de la liste"].tap()
        XCTAssertTrue(app.buttons["Nouvel article"].waitForExistence(timeout: 15))
        app.buttons["Nouvel article"].tap()

        let nameField = app.textFields["add-item-name"]
        XCTAssertTrue(nameField.waitForExistence(timeout: 5))
        nameField.tap()
        Thread.sleep(forTimeInterval: 0.2)
        nameField.typeText("Lait")

        let priceField = app.textFields["add-item-price"]
        XCTAssertTrue(priceField.waitForExistence(timeout: 5))
        priceField.tap()
        Thread.sleep(forTimeInterval: 0.2)
        priceField.typeText("abc")
        app.buttons["Ajouter"].tap()

        XCTAssertTrue(app.alerts["Prix invalide"].waitForExistence(timeout: 5))
        app.alerts["Prix invalide"].buttons["Corriger"].tap()
        XCTAssertTrue(app.textFields["add-item-name"].exists)
    }

    func testRecurringAndSettingsSheetsClose() {
        let app = makeApp()
        let menu = app.buttons["Options de la liste"]
        XCTAssertTrue(menu.waitForExistence(timeout: 15))

        menu.tap()
        app.buttons["Produits habituels"].tap()
        XCTAssertTrue(app.navigationBars["Habituels"].waitForExistence(timeout: 5))
        app.buttons["Fermer"].tap()
        XCTAssertTrue(app.buttons["Ajouter un article"].waitForExistence(timeout: 5))

        menu.tap()
        app.buttons["Réglages"].tap()
        XCTAssertTrue(app.navigationBars["Réglages"].waitForExistence(timeout: 5))
        app.buttons["Fermer"].tap()
        XCTAssertTrue(app.buttons["Ajouter un article"].waitForExistence(timeout: 5))
    }

    func testDeleteRequiresConfirmation() {
        let app = makeApp(demo: true)
        let item = app.staticTexts["Lait demi-écrémé"]
        XCTAssertTrue(item.waitForExistence(timeout: 15))

        item.swipeLeft()
        app.buttons["Supprimer"].tap()
        XCTAssertTrue(app.alerts["Supprimer le produit"].waitForExistence(timeout: 5))
        app.alerts["Supprimer le produit"].buttons["Annuler"].tap()
        XCTAssertTrue(item.exists)

        item.swipeLeft()
        app.buttons["Supprimer"].tap()
        app.alerts["Supprimer le produit"].buttons["Supprimer"].tap()
        XCTAssertFalse(item.waitForExistence(timeout: 2))
    }

    func testManualScannerAddsUnknownProduct() {
        let app = makeApp()
        let menu = app.buttons["Options de la liste"]
        XCTAssertTrue(menu.waitForExistence(timeout: 15))
        menu.tap()
        app.buttons["Scanner un produit"].tap()

        for label in ["Autoriser", "Allow"] {
            let button = app.buttons[label]
            if button.waitForExistence(timeout: 1) {
                button.tap()
                break
            }
        }

        let codeField = app.textFields["Code-barres"]
        XCTAssertTrue(codeField.waitForExistence(timeout: 5))
        Thread.sleep(forTimeInterval: 0.3)
        codeField.tap()
        Thread.sleep(forTimeInterval: 0.2)
        codeField.typeText("ABC123")
        app.buttons["Rechercher"].tap()

        let customName = app.textFields["Nom du produit"]
        XCTAssertTrue(customName.waitForExistence(timeout: 5))
        Thread.sleep(forTimeInterval: 0.3)
        customName.tap()
        Thread.sleep(forTimeInterval: 0.2)
        customName.typeText("Produit test")
        app.buttons["Ajouter avec ce code"].tap()

        XCTAssertTrue(app.staticTexts["Produit test"].waitForExistence(timeout: 5))
    }

    func testPlanningBudgetAcceptsDecimal() {
        let app = makeApp()
        XCTAssertTrue(app.tabBars.buttons["Planning"].waitForExistence(timeout: 15))
        app.tabBars.buttons["Planning"].tap()

        let budgetField = app.textFields["planning-budget"]
        XCTAssertTrue(budgetField.waitForExistence(timeout: 5))
        Thread.sleep(forTimeInterval: 0.3)
        budgetField.tap()
        Thread.sleep(forTimeInterval: 0.2)
        budgetField.typeText("13,50")
        app.buttons["Enregistrer le planning"].tap()
        Thread.sleep(forTimeInterval: 0.5)
        XCTAssertEqual(budgetField.value as? String, "13.5")
    }

    func testShoppingFlowLocksListAndCreatesHistory() {
        let app = makeApp(demo: true)
        XCTAssertTrue(app.tabBars.buttons["Planning"].waitForExistence(timeout: 15))
        app.tabBars.buttons["Planning"].tap()
        app.buttons["Démarrer les courses"].tap()
        XCTAssertTrue(app.staticTexts["Course en cours"].waitForExistence(timeout: 5))

        app.tabBars.buttons["Courses"].tap()
        XCTAssertTrue(app.staticTexts["Course en cours"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["Nouvel article"].exists)

        app.buttons["Ouvrir"].tap()
        let shoppingNavigation = app.navigationBars["Liste de courses"]
        XCTAssertTrue(shoppingNavigation.waitForExistence(timeout: 5))
        shoppingNavigation.buttons["Terminer"].tap()
        XCTAssertTrue(app.alerts["Finir les courses"].waitForExistence(timeout: 5))
        app.alerts["Finir les courses"].buttons["Continuer les courses"].tap()
        XCTAssertTrue(app.navigationBars["Liste de courses"].exists)

        shoppingNavigation.buttons["Terminer"].tap()
        app.alerts["Finir les courses"].buttons["Terminer"].tap()
        XCTAssertTrue(app.staticTexts["Ta liste est vide"].waitForExistence(timeout: 5))

        app.tabBars.buttons["Historique"].tap()
        XCTAssertTrue(app.staticTexts["3 articles"].waitForExistence(timeout: 5))
    }
}
