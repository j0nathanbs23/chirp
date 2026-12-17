plugins {
    id("com.android.application")
}

android {
    namespace = "app.chirp.reader"
    compileSdk = 33

    defaultConfig {
        applicationId = "app.chirp.reader"
        minSdk = 24
        targetSdk = 33
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = false
        }
    }
}

// Packages the web build (repo dist/index.html + public/media) into assets, so
// `./gradlew assembleDebug` produces the same APK as ../scripts/build-apk.sh.
val syncWebAssets by tasks.registering(Copy::class) {
    from(rootProject.layout.projectDirectory.dir("../dist")) {
        include("index.html")
        into("www")
    }
    from(rootProject.layout.projectDirectory.dir("../public/media")) {
        into("www/media")
    }
    into(layout.projectDirectory.dir("src/main/assets"))
    duplicatesStrategy = DuplicatesStrategy.INCLUDE
}

tasks.named("preBuild") {
    dependsOn(syncWebAssets)
}
