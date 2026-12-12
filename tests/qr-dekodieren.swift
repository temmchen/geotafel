// qr-dekodieren.swift – unabhängiger QR-Dekodierer für die Tests: liest PNG-Dateien mit CoreImage (CIDetector, wie
// die Kamera-App am iPhone) und schreibt je Datei eine Zeile "<Dateiname>\t<Text>" (leer, wenn nichts erkannt wurde).
// Aufruf: swift tests/qr-dekodieren.swift bild1.png bild2.png …
import Foundation
import CoreImage

let detektor = CIDetector(ofType: CIDetectorTypeQRCode, context: nil, options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])!
for pfad in CommandLine.arguments.dropFirst() {
  var text = ""
  if let bild = CIImage(contentsOf: URL(fileURLWithPath: pfad)) {
    let treffer = detektor.features(in: bild).compactMap { ($0 as? CIQRCodeFeature)?.messageString }
    text = treffer.first ?? ""
  }
  print((pfad as NSString).lastPathComponent + "\t" + text)
}
