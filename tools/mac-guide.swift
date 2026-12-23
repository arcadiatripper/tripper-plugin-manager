// Run from repository root with swift tools/mac-guide.swift [--windows].
import AppKit
import CoreImage

let windows = CommandLine.arguments.contains("--windows")
let url = "https://arcadiatripper.com/ko/flipper/#direct"
let w = 960, h = 1290
let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:w*2,pixelsHigh:h*2,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
bitmap.size = NSSize(width:w,height:h)
let gc = NSGraphicsContext(bitmapImageRep:bitmap)!
NSGraphicsContext.current = gc
let ink = 0x102342, blue = 0x1758C9, body = 0x344968, white = 0xFFFFFF
func color(_ n:Int)->NSColor { NSColor(srgbRed:CGFloat(n>>16)/255,green:CGFloat(n>>8&255)/255,blue:CGFloat(n&255)/255,alpha:1) }
func rect(_ x:Int,_ y:Int,_ width:Int,_ height:Int)->NSRect { NSRect(x:x,y:h-y-height,width:width,height:height) }
func box(_ x:Int,_ y:Int,_ width:Int,_ height:Int,_ r:Int,_ c:Int){
    color(c).setFill()
    NSBezierPath(roundedRect:rect(x,y,width,height),xRadius:CGFloat(r),yRadius:CGFloat(r)).fill()
}
func text(_ str:String,_ x:Int,_ y:Int,_ size:Int,_ c:Int=ink,_ weight:NSFont.Weight = .regular,_ width:Int=0) {
    let a:[NSAttributedString.Key:Any] = [.font:NSFont.systemFont(ofSize:CGFloat(size),weight:weight),.foregroundColor:color(c)]
    let s=(str as NSString).size(withAttributes:a)
    let start=CGFloat(x)+(width==0 ? 0:(CGFloat(width)-s.width)/2)
    precondition(start+s.width < CGFloat(w) && (width==0 || s.width < CGFloat(width)),str)
    (str as NSString).draw(at:NSPoint(x:start,y:CGFloat(h-y)-s.height),withAttributes:a)
}
func step(_ n:Int,_ y:Int,_ title:String) {
    box(48,y,44,44,22,blue)
    text(String(n),48,y+6,24,white,.bold,44)
    text(title,112,y+2,29,ink,.bold)
}
box(0,0,w,h,0,white)
box(0,0,w,195,0,0xE9F4FF)
let logo=NSImage(contentsOfFile:"assets/tripper.svg")!
logo.draw(in:rect(48,31,131,29))
text("plugin manager",191,34,19,0x21156C,.semibold)
if windows {
text("Windows   /   첫 실행 안내",673,34,18,blue,.semibold,239)
text("Windows에서 매니저가 열리지 않나요?",48,78,43,ink,.bold)
text("이 버전은 디지털 서명이 없어 처음 실행할 때 SmartScreen 경고가 뜰 수 있습니다.",50,145,21,body)
box(48,222,864,113,17,0xFFF4DD)
text("먼저 출처와 경고 내용을 확인하세요",72,236,23,0x7B3C05,.bold)
text("공식 배포처에서 받았고 파일이 변조되지 않았다고 확신할 때만 진행하세요.",72,270,21,0x623A1A)
text("바이러스나 악성 프로그램이 감지됐다는 경고가 나오면 실행하지 마세요.",72,299,21,0x623A1A,.semibold)
step(1,368,"ZIP 파일 전체를 새 폴더에 풀어 주세요")
text("ZIP 파일을 마우스 오른쪽 버튼으로 클릭하고 ‘모두 압축 풀기’를 선택하세요.",112,415,21,body)
text("DLL 파일과 ui 폴더가 필요하므로 실행 파일만 따로 옮기지 마세요.",112,447,21,body)
step(2,511,"압축을 푼 폴더에서 매니저를 여세요")
text("아래 파일을 두 번 클릭하세요. 매니저가 바로 열리면 끝입니다.",112,557,22,body)
box(112,601,755,55,12,0xEAF2FF)
text("tripper plugin manager.exe",112,613,23,blue,.bold,755)
text("‘Windows의 PC 보호’ 창이 뜨면 ‘추가 정보’를 클릭하세요.",112,673,21,body)
step(3,736,"파일 이름과 출처를 다시 확인하세요")
text("앱 이름이 위와 같고 출처를 신뢰할 수 있을 때만 ‘실행’을 선택하세요.",112,785,21,body)
text("확신이 없다면 ‘실행 안 함’을 선택하고 아래에서 flipper만 받으세요.",112,817,21,body)
box(112,866,755,51,12,0xF1F5FA)
text("‘실행’ 버튼이 없거나 보안 정책으로 차단되면 보호 기능을 끄지 말고 중단하세요.",126,881,18,0x334D6F,.medium)
} else {
text("macOS   /   첫 실행 안내",673,34,18,blue,.semibold,239)
text("Mac에서 매니저가 열리지 않나요?",48,78,44,ink,.bold)
text("이 버전은 Apple 공증을 받지 않아 처음 열 때 확인 메시지가 뜰 수 있습니다.",50,145,22,body)
box(48,222,864,113,17,0xFFF4DD)
text("먼저 출처와 경고 내용을 확인하세요",72,236,23,0x7B3C05,.bold)
text("공식 배포처에서 받았고 파일이 변조되지 않았다고 확신할 때만 진행하세요.",72,270,21,0x623A1A)
text("앱이 손상됐거나 Mac을 손상시킨다는 경고가 나오면 열지 마세요.",72,299,21,0x623A1A,.semibold)
step(1,368,"앱을 한 번 열어 보세요")
text("ZIP을 풀고 tripper plugin manager.app을 두 번 클릭하세요.",112,415,22,body)
text("개발자나 앱의 안전성을 확인할 수 없다는 알림이 뜨면 창을 닫으세요.",112,447,22,body)
step(2,511,"시스템 설정에서 ‘보안’을 찾으세요")
text("화면 왼쪽 위 Apple 메뉴에서 아래 순서로 이동하세요.",112,557,22,body)
let labels = [("시스템 설정",112,193),("개인정보 보호 및 보안",350,295),("보안",690,177)]
for (s,x,width) in labels {
    box(x,601,width,55,12,0xEAF2FF)
    text(s,x,613,22,blue,.bold,width)
}
for x in [305,645] {text("→",x,611,25,blue,.medium,45)}
text("오른쪽 화면을 아래로 스크롤하면 ‘보안’이 보입니다.",112,673,21,body)
step(3,736,"앱 이름을 확인하고 ‘그래도 열기’를 누르세요")
text("다시 확인하는 창에서 ‘열기’를 선택하고, 요청하면 Mac 암호를 입력하세요.",112,785,21,body)
text("이 앱만 예외로 허용됩니다. Mac 전체의 보안 설정은 그대로 두세요.",112,817,21,body)
box(112,866,755,51,12,0xF1F5FA)
text("버튼이 안 보이나요?  앱을 열려고 한 뒤 약 1시간만 표시됩니다. 1단계부터 다시 시도하세요.",126,881,18,0x334D6F,.medium)
}
box(0,958,w,332,0,0x112B54)
text("실행이 망설여지면 flipper만 받으세요",48,985,30,white,.bold)
text("매니저 없이도 모든 기능을 쓸 수 있습니다. 아래 주소에서",49,1035,21,0xE2EFFF)
text(windows ? "‘flipper만 받기’의 ‘Windows용 flipper’를 선택하세요." : "‘flipper만 받기’의 ‘Mac용 flipper’를 선택하세요.",49,1066,21,0xE2EFFF)
text(url,48,1114,24,0x8AE4FF,.semibold)
box(48,1180,864,1,0,0x3E577B)
text("flipper와 앞으로 나올 플러그인의 업데이트를 한곳에서 쉽게 받도록 매니저를 만들었습니다.",48,1201,20,0xE2EFFF)
text("플러그인에 자체 업데이트 기능이 없어 매니저 없이 쓰실 때는 새 버전을 매번 직접 받아야 합니다.",48,1234,20,0xE2EFFF)
let qr=CIFilter(name:"CIQRCodeGenerator",parameters:["inputMessage":Data(url.utf8),"inputCorrectionLevel":"M"])!.outputImage!
let context=CIContext(options:[.useSoftwareRenderer:true])
let image=context.createCGImage(qr,from:qr.extent)!
let side=image.width*4
box(742,984,170,170,14,white)
gc.cgContext.interpolationQuality = .none
gc.cgContext.draw(image,in:rect(827-side/2,1069-side/2,side,side))
gc.flushGraphics()
let png=bitmap.representation(using:.png,properties:[:])!
try png.write(to:URL(fileURLWithPath:windows ? "docs/00-Windows-Start-KO.png" : "docs/00-Mac-Start-KO.png"))
