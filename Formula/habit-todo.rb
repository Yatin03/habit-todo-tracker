class HabitTodo < Formula
  include Language::Python::Virtualenv

  desc "Simple habit and to-do tracker that keeps your data on your own computer"
  homepage "https://github.com/Yatin03/habit-todo-tracker"
  url "https://github.com/Yatin03/habit-todo-tracker/releases/download/v0.3.1/habit_todo_tracker-0.3.1-py3-none-any.whl",
      using: :nounzip
  sha256 "27033859086bab3ae35fc206ccffd27c705369a28a04e88db00499b5f1225e94"
  license "MIT"

  bottle do
    root_url "https://github.com/Yatin03/habit-todo-tracker/releases/download/v0.3.1"
    rebuild 1
    sha256 cellar: :any, arm64_sequoia: "b48e8f5a518b7993860d410e8dfe62e5d3dfd26351a1a3966f3467bb075d6486"
  end

  depends_on "python@3.14"

  def install
    virtualenv_create(libexec, "python3.14", system_site_packages: false)
    system "python3.14", "-m", "pip", "--python=#{libexec}/bin/python", "install", "--no-cache-dir",
           Dir["*.whl"].first
    bin.install_symlink libexec/"bin/habit-todo"
  end

  def caveats
    <<~EOS
      To add the Mac app to your Applications folder, run:
        habit-todo install-app
      To use it in your browser instead, run:
        habit-todo
    EOS
  end

  test do
    ENV["HABIT_TODO_DATA"] = testpath/"data"
    system bin/"habit-todo", "init"
    assert_path_exists testpath/"data/habits.yaml"

    if OS.mac?
      system bin/"habit-todo", "install-app"
      launcher = testpath/"Applications/Habit & Todo Tracker.app/Contents/MacOS/launch"
      assert_match "exec #{opt_libexec}/bin/python", launcher.read
      system libexec/"bin/python", "-c", "import webview, WebKit"
    end
  end
end
